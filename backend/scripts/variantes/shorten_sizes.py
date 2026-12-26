#!/usr/bin/env python3
"""
Analiza los listings con variante de TAMAÑO (SIZE_NAME) de groups.json y acorta
los que traen 3 medidas (AxBxC cm) a solo 2 (AxB), redondeando los decimales
hacia arriba.

Uso:
    python shorten_sizes.py                 -> genera analisis_size_variantes.csv/.xlsx
    python shorten_sizes.py --apply         -> además hace PATCH de /attributes/size en Amazon
                                               (ES por defecto; --marketplace <id> para otro)
"""
import json, re, math, csv, sys, os, argparse, time

HERE = os.path.dirname(os.path.abspath(__file__))
GROUPS = os.path.join(HERE, "groups.json")
OUT_CSV = os.path.join(HERE, "analisis_size_variantes.csv")
OUT_XLSX = os.path.join(HERE, "analisis_size_variantes.xlsx")

DIM = re.compile(r"\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?){2,}")


def has_size_theme(theme):
    return "SIZE" in theme.replace("SIZE/", "SIZE_NAME/")


def fmt(v):
    return (v or "").replace("x", " x ").replace("cm", " cm").strip()


def shorten(v):
    """Devuelve la versión de 2 medidas o None si no hay 3+ medidas."""
    v = fmt(v)
    if not v:
        return None
    m = DIM.search(v)
    if not m:
        return None
    nums = re.findall(r"\d+(?:[.,]\d+)?", m.group(0))
    if len(nums) < 3:
        return None
    kept = [str(math.ceil(float(n.replace(",", ".")))) for n in nums[:2]]
    rest = v[m.end():].strip()
    return " x ".join(kept) + ((" " + rest) if rest else "")


def _item_values(x, d):
    """(size_actual, size_nuevo) formateados de un hijo."""
    raw = d.get("dim") or d.get("size") or ""
    cur = fmt(raw)
    return cur, (shorten(raw) or cur)


def build_rows():
    D = json.load(open(GROUPS, encoding="utf-8"))
    rows = []
    for x in D["groups"]:
        if not has_size_theme(x["theme"]):
            continue
        theme = x["theme"]
        # estado final (ya acortado) de cada hijo, para detectar colisiones
        final = []
        base = {}
        for d in x["items"]:
            cur, new = _item_values(x, d)
            base[d["sku"]] = (cur, new)
            if theme == "SIZE_NAME":
                key = new
            elif "COLOR" in theme and "STYLE" not in theme:
                key = (new, (d.get("color") or d.get("colort") or "").strip().lower())
            elif "STYLE" in theme and "COLOR" not in theme:
                key = (new, (d.get("sdesc") or "").strip().lower())
            else:
                key = (new, (d.get("color") or d.get("colort") or "").strip().lower(),
                       (d.get("sdesc") or "").strip().lower())
            final.append((d["sku"], key))
        counts = {}
        for _, k in final:
            counts[k] = counts.get(k, 0) + 1
        dups = {d["sku"] for d in x["items"]
                if counts[next(k for s, k in final if s == d["sku"])] > 1
                and base[d["sku"]][1] != base[d["sku"]][0]}  # solo aviso si además cambia
        for d in x["items"]:
            cur, new = base[d["sku"]]
            aviso = ""
            if d["sku"] in dups:
                aviso = ("TALLA DUPLICADA en la familia tras acortar"
                         if theme == "SIZE_NAME"
                         else "COMBINACIÓN duplicada en la familia tras acortar")
            rows.append({
                "grupo": x["key"],
                "theme": theme,
                "productType": x["pt"],
                "sku": d["sku"],
                "asin": d.get("asin") or "",
                "titulo_actual": d.get("name") or "",
                "size_actual": cur,
                "n_medidas": len(re.findall(r"\d+(?:[.,]\d+)?", cur)) if cur else 0,
                "size_nuevo": new,
                "cambia": bool(new != cur),
                "aviso": aviso,
            })
    rows.sort(key=lambda r: (not r["cambia"], r["grupo"], r["sku"]))
    return rows


def write_csv(rows):
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def write_xlsx(rows):
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
    except ImportError:
        return
    wb = Workbook()
    ws = wb.active
    ws.title = "Size cambios"
    hdr = list(rows[0].keys())
    ws.append(hdr)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="232F3E")
    for r in rows:
        ws.append([r[k] for k in hdr])
    widths = [26, 20, 14, 14, 13, 70, 22, 10, 22, 8, 44]
    for i, wdt in enumerate(widths):
        ws.column_dimensions[chr(65 + i)].width = wdt
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    wb.save(OUT_XLSX)


def apply_to_amazon(rows, marketplace=None, write=False, limit=None):
    """PATCH /attributes/size. Por defecto modo VALIDATION_PREVIEW (no persiste)."""
    sys.path.insert(0, HERE)
    import sp  # noqa: E402

    MP = marketplace or sp.MP
    sp.set_marketplace(MP)
    lang = os.environ.get("SIZE_LANG_TAG", "es_ES")
    todo = rows[:limit] if limit else rows
    ok = errs = 0
    failures = []
    for r in todo:
        val = [{"value": r["size_nuevo"], "language_tag": lang, "marketplace_id": MP}]
        patch = [{"op": "replace", "path": "/attributes/size", "value": val}]
        body = {"productType": r["productType"], "patches": patch}
        params = None if write else {"mode": "VALIDATION_PREVIEW"}
        st, resp = sp.call("PATCH", r["sku"], body, params)
        status = resp.get("status")
        issues = [i for i in resp.get("issues", []) if i.get("severity") == "ERROR"]
        if write:
            good = status == "ACCEPTED" and not issues
        else:
            good = status == "VALID" and not issues
        if good:
            ok += 1
        else:
            errs += 1
            failures.append((r["sku"], st, status, issues[:2] or resp))
        print(f"{'WRITE ' if write else 'VALID '}{'OK  ' if good else 'FAIL'} {r['sku']} "
              f"{r['size_actual']} -> {r['size_nuevo']}"
              + ("" if good else f"  {st} {status} {issues[:1]}"))
    mode = "ESCRITOS" if write else "VALIDOS"
    print(f"\n{mode}: {ok}  FALLOS: {errs}")
    for f in failures[:30]:
        print("  ", f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true",
                    help="hace PATCH en Amazon (por defecto en modo validación, sin escribir)")
    ap.add_argument("--write", action="store_true",
                    help="con --apply, envía de verdad el PATCH a Amazon")
    ap.add_argument("--marketplace", default=None,
                    help="marketplace id (defecto ES A1RKKUPIHCS9HS)")
    ap.add_argument("--limit", type=int, default=None)
    args = ap.parse_args()
    rows = build_rows()
    write_csv(rows)
    write_xlsx(rows)
    changes = [r for r in rows if r["cambia"]]
    print(f"Total hijos con variante de tamaño: {len(rows)}")
    print(f"Con 3+ medidas (a acortar):         {len(changes)}")
    print(f"CSV:  {OUT_CSV}")
    print(f"XLSX: {OUT_XLSX}")
    if args.apply:
        apply_to_amazon(changes, args.marketplace, write=args.write, limit=args.limit)


if __name__ == "__main__":
    main()

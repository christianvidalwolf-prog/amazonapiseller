#!/usr/bin/env python3
"""
Reproducible cross-analysis for the "Minerales / Vives Cortada" EU availability audit.

Inputs (read-only):
  - audit-DE.csv / audit-FR.csv / audit-IT.csv : UNEDITED output of
      `npm run listing:audit -- --country=<P> --status=active --out=...`
      (run in this repo's audit tool against a provider-only filtered copy of
      catalogo_completo.csv; see resumen.md for the exact recipe and why).
  - <repo>/catalogo_completo.csv              : ES catalog (; sep, BOM), Active filter.
  - <repo>/inventario_fba.csv                 : FBA pool inventory (; sep, BOM).
      The FBA pool is PAN-EUROPEAN: `Disponible` units are NOT per-country and
      must NOT be summed across DE/FR/IT. Units are counted ONCE per SKU.
  - <repo>/fixed_prices.csv                   : sku;pais;precio.
  - <repo>/de_all_listing_report.tsv          : DE catalog cross-check (TSV).

Provider filter (Vives Cortada "Minerales"):
  SKU suffix in {VC, VCI, VCT, VCFBA, VCIFBA, RGVC, RGVCFBA}; numeric prefix = provider ref.
  regex: (RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$  (case-insensitive)

Per-SKU per-country classification (from the tool's unedited output):
  COMPRABLE        : `Comprable` == 'Si' (status contains BUYABLE)
  NO_COMPRABLE     : returned by API with non-empty status, not buyable (e.g. DISCOVERABLE)
  SIN_ESTADO       : returned by API but empty status (shell); often +13013 / no ASIN in mkt
  NO_DEVUELTO      : SKU absent from API output (tool emits literal 'NO DEVUELTO')
  no_existe_sin_oferta = NO_DEVUELTO + SIN_ESTADO  (no usable listing in that marketplace)
  NOTA: NO DEVUELTO never occurs in these runs; SIN_ESTADO is the observable no-listing signal.

Coverage matrix (per Active-ES provider SKU, denominator = total universe):
  comprable / existe pero no comprable / no existe (no oferta en el marketplace)

Output: plain-text report on stdout. No files are written.
"""
from __future__ import annotations

import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ---------------------------------------------------------------- constants
PROVIDER_RE = re.compile(r"(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$", re.IGNORECASE)
COUNTRIES = ["DE", "FR", "IT"]
HERE = Path(__file__).resolve().parent

COMPRABLE = "COMPRABLE"
NO_COMPRABLE = "NO_COMPRABLE"
SIN_ESTADO = "SIN_ESTADO"
NO_DEVUELTO = "NO_DEVUELTO"

CAT_COMPRABLE = "comprable"
CAT_EXISTE_NO_COMPRABLE = "existe_pero_no_comprable"
CAT_NO_EXISTE = "no_existe_sin_oferta"

SUFFIX_RE = re.compile(r"^[0-9]+([A-Za-z]+)$")


def is_provider(sku: str) -> bool:
    return bool(PROVIDER_RE.search(sku.strip()))


def suffix(sku: str) -> str:
    m = SUFFIX_RE.match(sku.strip())
    if not m:
        return "(sin sufijo)"
    return m.group(1).upper() or "(sin sufijo)"


def num(s: str) -> int:
    try:
        return int(float((s or "").strip()))
    except (ValueError, TypeError):
        return 0


def find_repo_root(start: Path) -> Path:
    for p in [start, *start.parents]:
        if (p / "catalogo_completo.csv").exists():
            return p
    return start


def split_line(line: str, sep: str) -> list[str]:
    """Mirror the audit tool's NAIVE split (no quote handling)."""
    return line.split(sep)


# ---------------------------------------------------------------- loaders
def load_universe_es_active(repo: Path) -> dict[str, dict]:
    """Provider + Active universe.

    IMPORTANT: catalogo_completo.csv has QUOTED fields containing ';'. The audit
    tool (audit-active.ts) splits naively on ';', so we must read with a REAL CSV
    parser here. (Naive split(';') silently drops ~70 provider SKUs; universe
    would be 1833 instead of 1903.) The tool itself receives a CLEANED ';' copy
    without quotes (see tmp-run recipe) so its naive split stays aligned.
    """
    import csv
    import io

    raw = (repo / "catalogo_completo.csv").read_text(encoding="utf-8-sig")
    by_sku: dict[str, dict] = {}
    reader = csv.DictReader(io.StringIO(raw), delimiter=";")
    for row in reader:
        sku = (row.get("seller-sku") or "").strip()
        if not sku:
            continue
        status = (row.get("status") or "").strip()
        if status != "Active":
            continue
        if not PROVIDER_RE.search(sku):
            continue
        item = {
            "sku": sku,
            "status": status,
            "qty_es": num(row.get("quantity") or ""),
            "channel": (row.get("fulfillment-channel") or "").strip(),
            "asin_es": (row.get("asin1") or "").strip(),
            "name": (row.get("item-name") or "").strip(),
        }
        by_sku.setdefault(sku, item)
    return by_sku


def load_audit(path: Path) -> dict[str, dict]:
    raw = path.read_text(encoding="utf-8-sig")
    lines = [l for l in raw.splitlines() if l]
    header = lines[0].split(";")
    cols = {name: i for i, name in enumerate(header)}
    out: dict[str, dict] = {}
    for line in lines[1:]:
        parts = line.split(";")
        rec = {name: (parts[i] if len(parts) > i else "") for name, i in cols.items()}
        out[rec["SKU"].strip()] = {
            "sku": rec["SKU"].strip(),
            "asin": rec.get("ASIN", "").strip(),
            "estado": rec.get("Estado", "").strip(),
            "comprable": rec.get("Comprable", "").strip(),
            "errors": [c for c in rec.get("Errores", "").split() if c],
            "warnings": [c for c in rec.get("Avisos", "").split() if c],
            "familia": rec.get("Familia", "").strip(),
            "titulo": rec.get("Titulo", "").strip(),
            "no_devuelto_flag": rec.get("Estado", "").strip() == "NO DEVUELTO",
        }
    return out


def load_inventory_fba(repo: Path) -> dict[str, int]:
    import csv
    import io

    raw = (repo / "inventario_fba.csv").read_text(encoding="utf-8-sig")
    out: dict[str, int] = {}
    reader = csv.DictReader(io.StringIO(raw), delimiter=";")
    for row in reader:
        sku = (row.get("SKU") or "").strip()
        if not sku:
            continue
        out[sku] = num(row.get("Disponible") or "")
    return out


def load_fixed_prices(repo: Path) -> list[tuple[str, str, float]]:
    raw = (repo / "fixed_prices.csv").read_text(encoding="utf-8-sig")
    out = []
    for line in raw.splitlines()[1:]:
        if not line.strip():
            continue
        parts = line.split(";")
        if len(parts) < 3:
            continue
        try:
            precio = float(parts[2].strip())
        except ValueError:
            precio = float("nan")
        out.append((parts[0].strip(), parts[1].strip().upper(), precio))
    return out


def load_de_report(repo: Path) -> dict[str, dict]:
    import csv
    import io

    raw = (repo / "de_all_listing_report.tsv").read_text(encoding="utf-8-sig")
    out: dict[str, dict] = {}
    reader = csv.DictReader(io.StringIO(raw), delimiter="\t")
    for row in reader:
        sku = (row.get("seller-sku") or "").strip()
        if not sku:
            continue
        try:
            price = float((row.get("price") or "").strip())
        except ValueError:
            price = 0.0
        out[sku] = {
            "qty": num(row.get("quantity") or ""),
            "price": price,
            "status": (row.get("status") or "").strip(),
            "asin": (row.get("asin1") or "").strip(),
        }
    return out


# ---------------------------------------------------------------- classify
def classify(sku: str, audit: dict[str, dict]) -> str:
    row = audit.get(sku)
    if row is None or row["no_devuelto_flag"] or row["estado"] == "NO DEVUELTO":
        return NO_DEVUELTO
    if row["comprable"] == "Sí":
        return COMPRABLE
    if row["estado"] == "":
        return SIN_ESTADO
    return NO_COMPRABLE


def coverage_cat(cat: str) -> str:
    if cat == COMPRABLE:
        return CAT_COMPRABLE
    if cat in (NO_DEVUELTO, SIN_ESTADO):
        return CAT_NO_EXISTE
    return CAT_EXISTE_NO_COMPRABLE


# ---------------------------------------------------------------- reports
def fmt_pct(n: int, d: int) -> str:
    return f"{(100.0 * n / d):.1f}%" if d else "n/a"


def main() -> int:
    repo = find_repo_root(HERE)
    print(f"# repo root: {repo}")
    print(f"# delivery : {HERE}")

    universe = load_universe_es_active(repo)
    skus = sorted(universe)
    N = len(skus)
    print(f"\n## Universe (ES Active + provider suffix)\nN = {N}")
    fam = Counter(suffix(s) for s in skus)
    for k, v in fam.most_common():
        print(f"  {k:<10} {v}")

    audits = {c: load_audit(HERE / f"audit-{c}.csv") for c in COUNTRIES}

    # ---- 1) per-country summary
    print("\n## 1) Per-country summary (denominator = N universe SKUs)")
    header = ["pais", "total", "comprables", "%", "no_comprables", "NO_DEVUELTO",
              "sin_estado", "no_existe_sin_oferta", "%no_existe", "con_errores"]
    print("  " + " | ".join(header))
    per_cat: dict[str, Counter] = {}
    for c in COUNTRIES:
        a = audits[c]
        cats = Counter(classify(s, a) for s in skus)
        per_cat[c] = cats
        con_err = sum(1 for s in skus if a.get(s, {}).get("errors"))
        no_dev = cats[NO_DEVUELTO]
        sin_est = cats[SIN_ESTADO]
        no_existe = no_dev + sin_est
        row = [c, str(N), str(cats[COMPRABLE]), fmt_pct(cats[COMPRABLE], N),
               str(cats[NO_COMPRABLE] + sin_est + no_dev), str(no_dev), str(sin_est),
               str(no_existe), fmt_pct(no_existe, N), str(con_err)]
        print("  " + " | ".join(row))

    # raw tool-consistent counts (not restricted to universe) for cross-check
    print("\n  raw output row counts (unedited files):")
    for c in COUNTRIES:
        a = audits[c]
        print(f"  {c}: rows={len(a)} buyable={sum(1 for r in a.values() if r['comprable']=='Sí')} "
              f"not={sum(1 for r in a.values() if r['comprable']!='Sí')} "
              f"NO_DEVUELTO={sum(1 for r in a.values() if r['no_devuelto_flag'])} "
              f"sin_estado={sum(1 for r in a.values() if r['estado']=='' and not r['no_devuelto_flag'])}")

    # ---- 2) coverage matrix
    print("\n## 2) Coverage matrix (% of N Active-ES provider SKUs)")
    print("  pais | comprable | existe_pero_no_comprable | no_existe_sin_oferta")
    for c in COUNTRIES:
        a = audits[c]
        buckets = Counter(coverage_cat(classify(s, a)) for s in skus)
        print(f"  {c} | {fmt_pct(buckets[CAT_COMPRABLE], N)} | "
              f"{fmt_pct(buckets[CAT_EXISTE_NO_COMPRABLE], N)} | {fmt_pct(buckets[CAT_NO_EXISTE], N)}")
    # fine detail
    print("\n  fine detail per pais:")
    for c in COUNTRIES:
        pc = per_cat[c]
        print(f"  {c}: comprable={pc[COMPRABLE]} no_comprable={pc[NO_COMPRABLE]} "
              f"sin_estado={pc[SIN_ESTADO]} no_devuelto={pc[NO_DEVUELTO]}")

    print("\n  sin_estado breakdown (empty status, not buyable):")
    for c in COUNTRIES:
        a = audits[c]
        se = [a[s] for s in skus if classify(s, a) == SIN_ESTADO]
        con13013 = sum(1 for r in se if "13013" in r["errors"])
        conasin = sum(1 for r in se if r["asin"])
        print(f"  {c}: sin_estado={len(se)} con13013_no_en_catalogo={con13013} con_ASIN={conasin} sin_ASIN={len(se)-conasin}")

    # ---- 3) cross-country pattern
    print("\n## 3) Cross-country (universe SKUs)")
    comp = {c: {s for s in skus if classify(s, audits[c]) == COMPRABLE} for c in COUNTRIES}
    all_three = comp["DE"] & comp["FR"] & comp["IT"]
    any_eu = comp["DE"] | comp["FR"] | comp["IT"]
    none_eu = set(skus) - any_eu
    print(f"  comprable in ALL DE+FR+IT      : {len(all_three)}  ({fmt_pct(len(all_three), N)})")
    print(f"  comprable in >=1 EU marketplace: {len(any_eu)}  ({fmt_pct(len(any_eu), N)})")
    print(f"  comprable in NONE of DE/FR/IT  : {len(none_eu)}  ({fmt_pct(len(none_eu), N)})")
    print(f"    (of which SOLO-ES: not buyable in DE, FR and IT)")
    # no-existe in all three
    no_existe_all = {s for s in skus if all(classify(s, audits[c]) in (NO_DEVUELTO, SIN_ESTADO) for c in COUNTRIES)}
    print(f"  no_existe_sin_oferta in ALL 3  : {len(no_existe_all)}  ({fmt_pct(len(no_existe_all), N)})")

    # ---- 4) top errors per pais
    print("\n## 4) Top errors per pais (ERROR severity; example = first SKU with that code)")
    for c in COUNTRIES:
        a = audits[c]
        cnt: Counter = Counter()
        example: dict[str, str] = {}
        for s in skus:
            row = a.get(s)
            if not row:
                continue
            for code in row["errors"]:
                cnt[code] += 1
                example.setdefault(code, s)
        print(f"\n  --- {c} (SKU with >=1 error: {sum(1 for s in skus if a.get(s,{}).get('errors'))}) ---")
        for code, k in cnt.most_common(10):
            print(f"  {code:<8} {k:>5}  ej. {example[code]}")

    # ---- 5) FBA stock immobilized where not buyable
    inv = load_inventory_fba(repo)
    print("\n## 5) FBA stock immobilized where SKU not buyable (PAN-EU pool; units counted ONCE per SKU)")
    print("  NOTE: FBA `Disponible` pool is pan-European; NOT per-country; numbers are NOT additive across paises.")
    fba_universe = {s for s in skus if s in inv}  # provider Active-ES SKUs that carry FBA inventory
    fba_stock = {s for s in fba_universe if inv[s] > 0}
    print(f"  provider FBA SKUs (in inventario_fba) within universe: {len(fba_universe)}; with Disponible>0: {len(fba_stock)}")
    # also count provider FBA stock SKUs NOT in ES-active universe
    prov_inv_stock = {s for s, q in inv.items() if is_provider(s) and q > 0}
    outside = prov_inv_stock - set(skus)
    print(f"  provider FBA with Disponible>0 total (any ES status): {len(prov_inv_stock)}; outside ES-active universe: {len(outside)} "
          f"(units outside universe, once per SKU: {sum(inv[s] for s in outside)})")
    total_stock_universe = sum(inv[s] for s in fba_stock)
    print(f"  total Disponible units on provider FBA SKUs in universe (once per SKU): {total_stock_universe}")

    print("\n  per-pais: FBA-stock SKUs NOT buyable in that pais | units affected in that pais (shared pool!)")
    immobilized_union: set[str] = set()
    for c in COUNTRIES:
        not_buy = {s for s in fba_stock if classify(s, audits[c]) != COMPRABLE}
        immobilized_union |= not_buy
        units = sum(inv[s] for s in not_buy)
        print(f"  {c}: not_buyable_fba_stock_skus={len(not_buy)} units_in_that_pais_view={units} "
              f"({fmt_pct(len(not_buy), len(fba_stock))} of provider FBA-stock)")
    print(f"\n  UNION across DE+FR+IT (not buyable in >=1 pais): {len(immobilized_union)} SKUs; "
          f"units counted ONCE per SKU = {sum(inv[s] for s in immobilized_union)} "
          f"({fmt_pct(sum(inv[s] for s in immobilized_union), total_stock_universe)} of provider FBA stock in universe)")
    not_all = {s for s in fba_stock if any(classify(s, audits[c]) != COMPRABLE for c in COUNTRIES)}
    not_none = {s for s in fba_stock if all(classify(s, audits[c]) == COMPRABLE for c in COUNTRIES)}
    print(f"  buyable in ALL 3 with FBA stock : {len(not_none)} SKUs; units once = {sum(inv[s] for s in not_none)}")
    print(f"  not buyable in >=1 with FBA stk : {len(not_all)} SKUs; units once = {sum(inv[s] for s in not_all)}")

    # FBA SKU without offer in DE/FR/IT
    print("\n## 6) FBA SKU without buyable offer in EU (provider FBA with stock)")
    fba_suffix_stock = {s for s in fba_stock}
    no_eu = {s for s in fba_suffix_stock if all(classify(s, audits[c]) != COMPRABLE for c in COUNTRIES)}
    no_offer_any = {s for s in fba_suffix_stock if any(classify(s, audits[c]) in (NO_DEVUELTO, SIN_ESTADO) for c in COUNTRIES)}
    print(f"  FBA-with-stock not buyable in ANY EU (DE,FR,IT): {len(no_eu)}; units once = {sum(inv[s] for s in no_eu)}")
    print(f"  FBA-with-stock no_existe_sin_oferta in >=1 EU  : {len(no_offer_any)}; units once = {sum(inv[s] for s in no_offer_any)}")

    # ---- 7) fixed prices vs actual presence
    fp = load_fixed_prices(repo)
    provider_set = set(skus)
    provider_fp = [(s, pais, precio) for (s, pais, precio) in fp if is_provider(s)]
    print("\n## 7) fixed_prices.csv vs actual presence in DE/FR/IT")
    print("  NOTE: literal NO_DEVUELTO never occurs in these audits (see sec.1); "
          "'no existe' derived = SIN_ESTADO (+NO_DEVUELTO). SKUs not in the ES-active universe are NOT audited.")
    print(f"  provider fixed-price rows (any pais): {len(provider_fp)}; "
          f"provider rows for DE/FR/IT: {sum(1 for _,p,_ in provider_fp if p in COUNTRIES)}")
    for c in COUNTRIES:
        a = audits[c]
        rows = [(s, precio) for (s, pais, precio) in provider_fp if pais == c]
        in_universe = [(s, precio) for (s, precio) in rows if s in provider_set]
        not_in_universe = [(s, precio) for (s, precio) in rows if s not in provider_set]
        literal_no_dev = [(s, precio) for (s, precio) in in_universe
                          if a.get(s, {}).get("no_devuelto_flag") or classify(s, a) == NO_DEVUELTO]
        no_existe = [(s, precio) for (s, precio) in in_universe if classify(s, a) in (NO_DEVUELTO, SIN_ESTADO)]
        not_buyable = [(s, precio) for (s, precio) in in_universe if classify(s, a) != COMPRABLE]
        print(f"\n  --- {c}: provider fixed-price rows={len(rows)} (in ES-active universe={len(in_universe)}, not audited={len(not_in_universe)}) ---")
        print(f"   precio fijo + NO_DEVUELTO (literal NO DEVUELTO in audit): {len(literal_no_dev)} {[s for s,_ in literal_no_dev][:8]}")
        print(f"   precio fijo + no_existe_sin_oferta (SIN_ESTADO/NO_DEVUELTO): {len(no_existe)} {[s for s,_ in no_existe][:8]}")
        print(f"   precio fijo + NO comprable (any cause, in universe)      : {len(not_buyable)} {[s for s,_ in not_buyable][:8]}")
        print(f"   precio fijo + SKU no en universo ES-Active (no auditado) : {len(not_in_universe)} {[s for s,_ in not_in_universe][:8]}")

    # ---- 8) GPSR / 100632
    print("\n## 8) GPSR 100632 and related repeated issues")
    for c in COUNTRIES:
        a = audits[c]
        gpsr = sorted(s for s in skus if "100632" in a.get(s, {}).get("errors", []))
        print(f"  {c}: 100632 count={len(gpsr)}; not_buyable_with_100632="
              f"{sum(1 for s in gpsr if classify(s,a)!=COMPRABLE)}; examples={gpsr[:6]}")
    # 13013 not in catalog
    print("\n## 8b) 13013 (producto no en catalogo) counts")
    for c in COUNTRIES:
        a = audits[c]
        n = sum(1 for s in skus if "13013" in a.get(s, {}).get("errors", []))
        print(f"  {c}: 13013 count={n}")

    # ---- 9) DE report cross-check
    de = load_de_report(repo)
    print("\n## 9) DE official catalog cross-check (de_all_listing_report.tsv, universe SKUs)")
    present = [s for s in skus if s in de]
    qty = [s for s in skus if de.get(s, {}).get("qty", 0) > 0]
    price = [s for s in skus if de.get(s, {}).get("price", 0) > 0]
    active = [s for s in skus if de.get(s, {}).get("status") == "Active"]
    buyable_de = comp["DE"]
    print(f"  universe N={N}; present in DE report={len(present)}; DE Active={len(active)}; "
          f"DE qty>0={len(qty)}; DE price>0={len(price)}; BUYABLE in live DE={len(buyable_de)}")
    # contrast: DE report says qty>0 but live not buyable
    contrast = {s for s in qty if s not in buyable_de}
    print(f"  DE report qty>0 BUT not BUYABLE live DE : {len(contrast)}; units(qty in DE report, once per SKU)="
          f"{sum(de[s]['qty'] for s in contrast)}; examples={sorted(contrast)[:6]}")
    # price in DE report but not buyable
    pcontrast = {s for s in price if s not in buyable_de}
    print(f"  DE report price>0 BUT not BUYABLE live DE: {len(pcontrast)}")

    # ---- 10) fulfillment channel breakdown among universe
    print("\n## 10) ES fulfillment-channel of universe")
    ch = Counter(universe[s]["channel"] for s in skus)
    for k, v in ch.most_common():
        print(f"  {k or '(vacio)':<12} {v}")

    return 0


if __name__ == "__main__":
    sys.exit(main())

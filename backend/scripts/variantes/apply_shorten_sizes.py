#!/usr/bin/env python3
"""
Aplica el acortado de SIZE_NAME (3 medidas -> 2, decimales hacia arriba) a los
listings hijos de Amazon, en ES y/o FR/IT/DE.

Para cada SKU:
  1) GET del listing en el marketplace (size actual real)
  2) si el size tiene 3+ medidas, calcula el acortado
  3) PATCH /attributes/size con el nuevo valor

Uso:
    python apply_shorten_sizes.py                       # ES, modo preview (no escribe)
    python apply_shorten_sizes.py --write               # ES, escribe
    python apply_shorten_sizes.py --write --mps ES,FR,IT,DE
"""
import os, re, csv, sys, math, json, time, threading, argparse, itertools
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
CSV = os.path.join(HERE, "analisis_size_variantes.csv")
EU_LOG = os.path.join(HERE, "eu_write_log.jsonl")

MPS = {
    "ES": ("A1RKKUPIHCS9HS", "es_ES"),
    "FR": ("A13V1IB3VIYZZH", "fr_FR"),
    "IT": ("APJ6JRA9NG5V4", "it_IT"),
    "DE": ("A1PA6795UKMFR9", "de_DE"),
}
DIM = re.compile(r"\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?){2,}")


def fmt(v):
    return (v or "").replace("x", " x ").replace("cm", " cm").strip()


def shorten(v):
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


def load_skus():
    out = []
    with open(CSV, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["cambia"] == "True":
                out.append(r)
    return out


def eu_present(mp):
    """SKUs aceptados como hijos en ese marketplace EU (según el log)."""
    s = set()
    try:
        for l in open(EU_LOG, encoding="utf-8"):
            x = json.loads(l)
            if x.get("mp") == mp and x.get("op") == "PATCH child" \
               and x.get("resp", {}).get("status") == "ACCEPTED":
                s.add(x["sku"])
    except FileNotFoundError:
        pass
    return s


class Gate:
    """espaciado global entre llamadas (aprox. rate limit de 5/s)."""
    def __init__(self, interval):
        self.interval = interval
        self.lock = threading.Lock()
        self.last = 0.0

    def wait(self):
        with self.lock:
            w = self.last + self.interval - time.time()
            if w > 0:
                time.sleep(w)
            self.last = time.time()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--mps", default="ES")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--limit", type=int, default=None)
    args = ap.parse_args()

    rows = load_skus()
    if args.limit:
        rows = rows[: args.limit]
    sys.path.insert(0, HERE)
    import sp  # noqa: E402

    gate = Gate(0.2)
    report = []

    for code in [m.strip().upper() for m in args.mps.split(",")]:
        mp, lang = MPS[code]
        sp.set_marketplace(mp)
        if code == "ES":
            targets = rows
        else:
            present = eu_present(code)
            targets = [r for r in rows if r["sku"] in present]
        print(f"\n=== {code} ({mp}) · {len(targets)} SKUs objetivo ===", flush=True)

        def work(r):
            sku = r["sku"]
            try:
                gate.wait()
                st, j = sp.call("GET", sku, params={
                    "includedData": "summaries,attributes"})
                s = (j.get("summaries") or [{}])[0]
                cur = ((j.get("attributes", {}).get("size") or [{}])[0]).get("value")
                new = shorten(cur)
                if not new:
                    return (code, sku, "OMIT", cur, "", "sin 3 medidas")
                pt = s.get("productType") or r["productType"]
                body = {"productType": pt, "patches": [
                    {"op": "replace", "path": "/attributes/size",
                     "value": [{"value": new, "language_tag": lang,
                                "marketplace_id": mp}]}]}
                params = None if args.write else {"mode": "VALIDATION_PREVIEW"}
                gate.wait()
                st2, resp = sp.call("PATCH", sku, body, params)
                issues = [i for i in resp.get("issues", []) if i.get("severity") == "ERROR"]
                expect = "ACCEPTED" if args.write else "VALID"
                good = resp.get("status") == expect and not issues
                return (code, sku, "OK" if good else "FAIL", cur, new,
                        "" if good else f"{st2} {resp.get('status')} {issues[:1]}")
            except Exception as e:  # noqa: BLE001
                return (code, sku, "FAIL", "", "", repr(e))

        ok = omit = fail = 0
        with ThreadPoolExecutor(args.workers) as ex:
            for code2, sku, status, cur, new, note in ex.map(work, targets):
                report.append((code2, sku, status, cur, new, note))
                if status == "OK":
                    ok += 1
                elif status == "OMIT":
                    omit += 1
                else:
                    fail += 1
                    print(f"  FAIL {sku} {cur!r} -> {new!r} {note}", flush=True)
                n = ok + omit + fail
                if n % 50 == 0:
                    print(f"  ...{n}/{len(targets)}  OK={ok} omit={omit} fail={fail}",
                          flush=True)
        print(f"  {code}: OK={ok} omit={omit} fail={fail} "
              f"({'ESCRITO' if args.write else 'preview'})", flush=True)

    outp = os.path.join(HERE, "apply_size_result.jsonl")
    with open(outp, "w", encoding="utf-8") as f:
        for r in report:
            f.write(json.dumps({"mp": r[0], "sku": r[1], "status": r[2],
                                "size_actual": r[3], "size_nuevo": r[4],
                                "note": r[5]}, ensure_ascii=False) + "\n")
    print("\nResultado:", outp)


if __name__ == "__main__":
    main()

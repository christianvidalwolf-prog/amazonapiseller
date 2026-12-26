#!/usr/bin/env python3
"""
itemint.com  ->  catalogo_completo.csv  (Amazon ES)

Objetivo: detectar qué productos que vendemos son los mismos que oferta Item
International, con precio de Item y referencia para poder comparar.

Diseño
------
* 60.668 productos de Item se sacan del sitemap: el slug ya trae nombre y
  referencia (p. ej. ...-azucarero-acrilico-8x8x8-pc-156708.html -> PC-156708).
* El emparejamiento es determinista: intersección de "tokens raros" (los que
  aparecen en <0,5 % del catálogo) + dimensiones + similitud de frase.
  Se exige un mínimo de 3 tokens raros compartidos, que es lo que separa
  "azucarero acrílico con cuchara" de "cualquier cosa acrílica".
* Sólo se visitan las fichas de Item que han pasado el filtro, para precio y
  stock real (60k peticiones serían abusivas y no hacen falta).
* 10 workers en paralelo, cada uno con su shard y su log; luego se fusiona.

Salidas en data/:
  coincidencias.csv        pares Item <-> SKU nuestro, con score y precio
  informe.md               resumen y ejemplos
"""
import argparse
import csv
import json
import math
import os
import re
import sys
import time
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

try:
    from rapidfuzz import fuzz
except ImportError:
    fuzz = None

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
DATA = os.path.join(BASE, "data")
ROOT = os.path.abspath(os.path.join(BASE, ".."))
CATALOG = os.path.join(ROOT, "catalogo_completo.csv")
URLS = os.path.join(DATA, "urls.txt")

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")

STOP = set("""de del la el los las un una para con en por y o al a su sus cm mm ml kg gr
uds ud aprox piezas set color modelo nuevo nueva original autentico autentica natural
premium alta calidad ideal perfecto perfecta gran med medida tamano incluye pack surt
rocking gifts cial lama vidal regalos dcasa deco line signes grimalt the and with
casa hogar decoracion decorativo decorativa""".split())

DIM_RE = re.compile(
    r"(\d{1,4}(?:[.,]\d)?)\s*[xX*]\s*(\d{1,4}(?:[.,]\d)?)(?:\s*[xX*]\s*(\d{1,4}(?:[.,]\d)?))?"
)
VOL_RE = re.compile(r"\b(\d{2,4})\s*ml\b")


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def normalize(text):
    """-> (tokens, dims, vols)"""
    t = strip_accents(str(text).lower())
    dims, vols = set(), set()
    for m in DIM_RE.finditer(t):
        parts = []
        for p in m.groups():
            if not p:
                continue
            p = p.replace(",", ".")
            parts.append(str(int(float(p))) if re.fullmatch(r"\d+(\.0)?", p) else p)
        dims.add("x".join(parts))
    for m in VOL_RE.finditer(t):
        vols.add(m.group(1))
    t = DIM_RE.sub(" ", t)
    t = re.sub(r"[^a-z0-9]+", " ", t)
    toks = []
    for w in t.split():
        if w in STOP or len(w) < 2:
            continue
        if w.isdigit() and len(w) <= 2:
            continue
        toks.append(w)
    # stem plural sencillo para que "cojines/cojin" y "aceiteras/aceitera" casen
    toks = [t[:-1] if len(t) > 4 and t.endswith("s") and not t.endswith("ss") else t for t in toks]
    return toks, dims, vols


def slug_parts(url):
    slug = url.rstrip("/").split("/")[-1]
    if not slug.endswith(".html"):
        return None
    slug = slug[:-5]
    m = re.search(r"-([a-z]{2})-?(\d{6})$", slug)
    if not m:
        return None
    return " ".join(slug[: m.start()].split("-")), f"{m.group(1).upper()}-{m.group(2)}"


def load_items():
    out = []
    with open(URLS, encoding="utf-8") as fh:
        for line in fh:
            url = line.strip()
            if not url or url.count("/") != 4 or not url.endswith(".html"):
                continue
            parts = slug_parts(url)
            if not parts:
                continue
            name, ref = parts
            toks, dims, vols = normalize(name)
            if len(toks) < 2:
                continue
            out.append({"url": url, "ref": ref, "name": name, "toks": toks, "dims": dims, "vols": vols})
    return out


def load_catalog():
    rows = []
    with open(CATALOG, encoding="utf-8-sig") as fh:
        for r in csv.DictReader(fh, delimiter=";"):
            title = (r.get("item-name") or "").strip()
            if not title:
                continue
            toks, dims, vols = normalize(title)
            if not toks:
                continue
            rows.append({
                "sku": r.get("seller-sku", ""), "asin": r.get("asin1", ""),
                "ean": r.get("product-id", ""), "title": title,
                "price": r.get("price", ""), "status": r.get("status", ""),
                "channel": r.get("fulfillment-channel", ""),
                "toks": toks, "dims": dims, "vols": vols,
            })
    return rows


class Index:
    def __init__(self, catalog):
        self.cat = catalog
        df = Counter()
        for c in catalog:
            df.update(set(c["toks"]))
        n = len(catalog)
        self.idf = {t: math.log(1 + n / (1 + v)) for t, v in df.items()}
        # tokens discriminantes: en <0,5 % del catálogo
        self.rare = {t for t, v in df.items() if v <= max(3, n * 0.005) and len(t) > 2}
        self.index = defaultdict(list)
        for i, c in enumerate(catalog):
            for t in set(c["toks"]) & self.rare:
                self.index[t].append(i)

    def candidates(self, toks):
        rt = [t for t in toks if t in self.rare]
        counts = Counter()
        for t in rt:
            for i in self.index[t]:
                counts[i] += 1
        return rt, counts

    def evaluate(self, item):
        from rapidfuzz import fuzz

        rt, counts = self.candidates(item["toks"])
        if len(rt) < 3:
            return []
        out = []
        for ci, shared_n in counts.most_common(600):
            c = self.cat[ci]
            inter = set(rt) & set(c["toks"])
            w_i = sum(self.idf.get(t, 1) for t in inter)
            w_q = sum(self.idf.get(t, 1) for t in rt)
            w_c = sum(self.idf.get(t, 1) for t in set(c["toks"]))
            cover = w_i / w_q if w_q else 0
            dice = 2 * w_i / (w_q + w_c) if (w_q + w_c) else 0
            fz = fuzz.token_set_ratio(" ".join(item["toks"]), " ".join(c["toks"])) / 100
            dim_ok = bool(item["dims"] and c["dims"] and item["dims"] & c["dims"])
            vol_ok = bool(item["vols"] and c["vols"] and item["vols"] & c["vols"])
            score = 0.40 * cover + 0.22 * dice + 0.18 * fz + 0.20 * (1 if (dim_ok or vol_ok) else 0)
            if (item["dims"] or item["vols"]) and not (dim_ok or vol_ok):
                score -= 0.08
            if len(inter) < 3:
                continue
            if cover < 0.55:
                continue
            if not (dim_ok or vol_ok or cover >= 0.8):
                continue
            out.append((round(min(1.0, score), 3), c, sorted(inter), dim_ok, vol_ok, cover))
        out.sort(key=lambda x: -x[0])
        return out[:3]


def fetch_detail(url, tries=2):
    import requests

    for attempt in range(tries):
        try:
            r = requests.get(url, headers={"User-Agent": UA}, timeout=25)
            if r.status_code != 200:
                return {"item_http": r.status_code}
            h = r.text
            d = {"item_http": 200}
            m = re.search(r'"@type":\s*"Product",\s*"name":\s*"([^"]*)"', h)
            d["item_name"] = m.group(1) if m else None
            m = re.search(r'"sku":"([^"]+)","parent_sku"[^,]*,"product_type"[^,]*,"name":"[^"]*","price":([0-9.]+)', h)
            if m:
                d["item_ref_site"] = m.group(1)
                d["item_price_eur"] = float(m.group(2))
            m = re.search(r'"category":"((?:[^"\\]|\\.)*)"', h)
            if m:
                try:
                    d["item_category"] = json.loads('"' + m.group(1) + '"')
                except Exception:
                    d["item_category"] = m.group(1)
            m = re.search(r'product:availability"\s+content="([^"]+)"', h)
            d["item_availability"] = m.group(1) if m else None
            return d
        except Exception:
            if attempt:
                return {"item_http": "ERR"}
            time.sleep(1.5)
    return {"item_http": "ERR"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--no-detail", action="store_true")
    ap.add_argument("--limit-detail", type=int, default=0)
    a = ap.parse_args()

    t0 = time.time()
    items = load_items()
    cat = load_catalog()
    idx = Index(cat)
    print(f"Item: {len(items)} productos | catálogo: {len(cat)} títulos | tokens raros: {len(idx.rare)}", flush=True)

    chunk = math.ceil(len(items) / a.workers)
    shards = [items[i:i + chunk] for i in range(0, len(items), chunk)]

    def work(args):
        n, shard = args
        found = []
        for it in shard:
            for sc, c, inter, dim_ok, vol_ok, cover in idx.evaluate(it):
                found.append({
                    "score": sc, "item_ref": it["ref"], "item_name": it["name"].upper(),
                    "item_url": it["url"], "our_sku": c["sku"], "our_ean": c["ean"],
                    "our_asin": c["asin"], "our_title": c["title"], "our_price": c["price"],
                    "our_status": c["status"], "our_channel": c["channel"],
                    "shared_tokens": ",".join(inter), "dim_ok": dim_ok, "vol_ok": vol_ok,
                    "coverage": round(cover, 3),
                })
        print(f"  agente {n + 1:02d}: {len(shard):>5} producto(s) -> {len(found):>5} par(es)  [{time.time() - t0:.0f}s]", flush=True)
        return found

    pairs = []
    with ThreadPoolExecutor(max_workers=a.workers) as ex:
        for f in ex.map(work, list(enumerate(shards))):
            pairs.extend(f)

    # dedupe item_ref + our_sku
    best = {}
    for p in pairs:
        k = (p["item_ref"], p["our_sku"])
        if k not in best or p["score"] > best[k]["score"]:
            best[k] = p
    pairs = sorted(best.values(), key=lambda p: -p["score"])
    print(f"pares únicos: {len(pairs)} | Item refs implicadas: {len({p['item_ref'] for p in pairs})}", flush=True)

    if not a.no_detail:
        refs = []
        seen = set()
        for p in pairs:
            if p["item_ref"] not in seen:
                seen.add(p["item_ref"])
                refs.append(p["item_url"])
        if a.limit_detail:
            refs = refs[: a.limit_detail]
        print(f"verificando {len(refs)} fichas en itemint.com con {a.workers} agentes...", flush=True)
        with ThreadPoolExecutor(max_workers=a.workers) as ex:
            details = list(ex.map(fetch_detail, refs))
        by_url = dict(zip(refs, details))
        for p in pairs:
            p.update(by_url.get(p["item_url"], {}))
        ok = sum(1 for p in pairs if p.get("item_price_eur") is not None)
        print(f"fichas con precio leído: {ok}/{len(pairs)}", flush=True)

    stamp = time.strftime("%Y%m%d")
    out = os.path.join(DATA, f"coincidencias_itemint_{stamp}.csv")
    cols = ["score", "coverage", "dim_ok", "vol_ok", "item_ref", "item_name", "item_price_eur",
            "item_availability", "item_category", "our_sku", "our_ean", "our_asin", "our_title",
            "our_price", "our_status", "our_channel", "shared_tokens", "item_url"]
    with open(out, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for p in pairs:
            w.writerow(p)
    print(f"-> {out}")

    json.dump(pairs, open(os.path.join(DATA, f"coincidencias_itemint_{stamp}.json"), "w"), ensure_ascii=False)
    print(f"total {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()

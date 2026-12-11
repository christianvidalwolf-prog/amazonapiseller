#!/usr/bin/env python3
"""
Audita el idioma de los listings por marketplace (ES/DE/FR/IT) y detecta los que
NO están traducidos al idioma del país.

- Descarga GET_MERCHANT_LISTINGS_ALL_DATA por marketplace (SP-API Reports).
- Guarda el TSV crudo en docs/auditorias/idiomas-<fecha>/<CC>_listings.tsv
- Compara título/descripción con el listing de ES del mismo SKU y clasifica el idioma.
- Salida: <CC>_sin_traducir.csv + resumen.md

Uso:  python3 scripts/lang-audit.py
"""
from __future__ import annotations

import csv
import difflib
import gzip
import os
import re
import sys
import time
import unicodedata
from datetime import datetime

import requests
from langdetect import DetectorFactory, detect_langs

DetectorFactory.seed = 0

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from auth import get_access_token, get_base_url  # noqa: E402

MARKETS = {"ES": "A1RKKUPIHCS9HS", "DE": "A1PA6795UKMFR9", "FR": "A13V1IB3VIYZZH", "IT": "APJ6JRA9NG5V4"}
DATE = datetime.now().strftime("%Y-%m-%d")
OUTDIR = os.path.join("docs", "auditorias", f"idiomas-{DATE}")
REPORT_TYPE = "GET_MERCHANT_LISTINGS_ALL_DATA"


def log(msg: str) -> None:
    print(f"[{datetime.now():%H:%M:%S}] {msg}", flush=True)


def request_report(marketplace_id: str) -> str:
    token = get_access_token()
    res = requests.post(
        f"{get_base_url()}/reports/2021-06-30/reports",
        headers={"x-amz-access-token": token, "Content-Type": "application/json"},
        json={"reportType": REPORT_TYPE, "marketplaceIds": [marketplace_id]},
        timeout=60,
    )
    res.raise_for_status()
    return res.json()["reportId"]


def wait_report(report_id: str, timeout: int = 1800) -> str:
    start = time.time()
    while time.time() - start < timeout:
        res = requests.get(
            f"{get_base_url()}/reports/2021-06-30/reports/{report_id}",
            headers={"x-amz-access-token": get_access_token()},
            timeout=60,
        )
        res.raise_for_status()
        data = res.json()
        status = data.get("processingStatus")
        if status == "DONE":
            return data["reportDocumentId"]
        if status in ("FATAL", "CANCELLED"):
            raise RuntimeError(f"Reporte {report_id} {status}")
        time.sleep(10)
    raise TimeoutError(f"Reporte {report_id} sin terminar")


def download(doc_id: str) -> str:
    res = requests.get(
        f"{get_base_url()}/reports/2021-06-30/documents/{doc_id}",
        headers={"x-amz-access-token": get_access_token()},
        timeout=60,
    )
    res.raise_for_status()
    info = res.json()
    raw = requests.get(info["url"], timeout=180).content
    if info.get("compressionAlgorithm") == "GZIP":
        raw = gzip.decompress(raw)
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("latin1", errors="replace")


def fetch_market(code: str) -> list[dict]:
    cached = os.path.join(OUTDIR, f"{code}_listings.tsv")
    if os.path.exists(cached) and "--refresh" not in sys.argv:
        with open(cached, encoding="utf-8") as fh:
            lines = fh.read().splitlines()
        header = lines[0].split("\t")
        rows = [dict(zip(header, l.split("\t"))) for l in lines[1:] if len(l.split("\t")) == len(header)]
        for r in rows:
            r["_cc"] = code
        log(f"{code}: {len(rows)} listings (caché)")
        return rows
    log(f"{code}: solicitando informe…")
    report_id = request_report(MARKETS[code])
    doc_id = wait_report(report_id)
    text = download(doc_id)
    lines = text.splitlines()
    if not lines:
        return []
    header = lines[0].split("\t")
    rows = []
    for line in lines[1:]:
        parts = line.split("\t")
        if len(parts) != len(header):
            continue
        row = dict(zip(header, parts))
        row["_cc"] = code
        rows.append(row)
    path = os.path.join(OUTDIR, f"{code}_listings.tsv")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))
    log(f"{code}: {len(rows)} listings → {path}")
    return rows


SPANISH_MARKERS = [
    " madera ", " reloj ", " lampara ", " pared ", " juego de ", " unidades ", " medidas ",
    " hecho a mano ", " hogar ", " con enchufe ", " de la ", " de pared ", " y el ", " y la ",
    " figura ", " adorno ", " soporte ", " bandeja ", " caja de ", " set de ",
]


def norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", (text or "").lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^a-z0-9ñçß ]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


# Señales por idioma: palabras/expresiones que aparecen en fichas de producto.
SIGNALS = {
    "es": {
        "words": [" de la ", " de pared ", " con ", " para ", "figura", "decorativ", "madera", "resina",
                  "lampara", "reloj", "juego de", "incluye", "unidades", "medidas", "aprox", "color ",
                  "alto", "ancho", "largo", "hecho a mano", "acabado", "hogar", "regalo", "estilo",
                  "y ", "del ", "los ", "las ", "una ", "un "],
        "chars": "ñ¿¡",
    },
    "de": {
        "words": [" und ", " mit ", " für ", " aus ", "der ", "die ", "das ", "wand", "dekofigur",
                  "stück", "geschenk", "größe", "hoch", "breit", "handarbeit", "zimmer", "wohnung",
                  "salzlampe", "holzsockel", "gusseisen", "weißblech", "kunstharz", "eichen"],
        "chars": "ßäöü",
    },
    "fr": {
        "words": [" et ", " avec ", " pour ", " dans ", "décoration", "decorative", "figurine",
                  "bois ", "résine", "lampe", "horloge", "ensemble", "pièce", "couleur", "hauteur",
                  "largeur", "fait main", "finition", "maison", "cadeau", "mur ", "les ", "des "],
        "chars": "çœ",
    },
    "it": {
        "words": [" e ", " con ", " per ", " nel ", "decorativ", "figura", "legno", "resina",
                  "lampada", "orologio", "set di", "pezzi", "colore", "altezza", "larghezza",
                  "fatto a mano", "finitura", "casa", "regalo", "parete", "della", "delle"],
        "chars": "",
    },
    "en": {
        "words": [" the ", " and ", " with ", " for ", "gift", "home", "decor", "handmade",
                  "wood ", "resin", "lamp", "clock", "size", "color", "pack of", "inches"],
        "chars": "",
    },
}


def detect_lang(text: str) -> tuple[str, float]:
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) < 12:
        return "unknown", 0.0
    try:
        langs = detect_langs(text)
    except Exception:
        return "unknown", 0.0
    if not langs:
        return "unknown", 0.0
    return langs[0].lang, float(langs[0].prob)


def verdict(row: dict, es_row: dict | None, target: str) -> tuple[str, str, str]:
    name = row.get("item-name", "") or ""
    desc = row.get("item-description", "") or ""

    if es_row:
        es_name = es_row.get("item-name", "") or ""
        es_desc = es_row.get("item-description", "") or ""
        n_name, n_es = norm(name), norm(es_name)
        if n_es and len(n_name) >= 15:
            if n_name == n_es:
                return "CONFIRMADO", "título idéntico al de ES", "es"
            sim = difflib.SequenceMatcher(None, n_name, n_es).ratio()
            if sim >= 0.95:
                return "PROBABLE", f"título casi idéntico al de ES ({sim:.0%})", "es"
            marcadores = sum(1 for w in SPANISH_MARKERS if w in f" {n_name} ")
            if marcadores >= 2:
                return "PROBABLE", f"título con {marcadores} términos en español", "es"
        if es_desc and len(norm(desc)) >= 40 and norm(es_desc) == norm(desc):
            return "CONFIRMADO", "descripción idéntica a la de ES", "es"

    if len(desc) >= 200:
        lang, prob = detect_lang(desc)
        if lang == "es" and prob >= 0.90:
            return "CONFIRMADO", "descripción en español", lang
        if lang == target and prob >= 0.70:
            return "NO", "", lang
        if lang != target and prob >= 0.90:
            return "PROBABLE", f"descripción en {lang}", lang
    return "NO", "", "unknown"


def main() -> None:
    os.makedirs(OUTDIR, exist_ok=True)
    data = {}
    for code in MARKETS:
        data[code] = fetch_market(code)
    es_by_sku = {r.get("seller-sku", ""): r for r in data.get("ES", [])}

    summary = {}
    for code in ("DE", "FR", "IT"):
        rows = data.get(code, [])
        out = []
        for r in rows:
            sku = r.get("seller-sku", "")
            v, motivo, lang = verdict(r, es_by_sku.get(sku), code.lower())
            if v == "NO":
                continue
            out.append({
                "pais": code,
                "sku": sku,
                "asin": r.get("asin1", ""),
                "estado": r.get("status", ""),
                "cantidad": r.get("quantity", ""),
                "precio": r.get("price", ""),
                "veredicto": v,
                "motivo": motivo,
                "idioma_detectado": lang,
                "titulo": (r.get("item-name", "") or "")[:180],
            })
        out.sort(key=lambda x: (x["veredicto"] != "SI", x["estado"] != "Active", x["sku"]))
        path = os.path.join(OUTDIR, f"{code}_sin_traducir.csv")
        with open(path, "w", newline="", encoding="utf-8-sig") as fh:
            w = csv.DictWriter(fh, fieldnames=list(out[0].keys()) if out else ["pais"])
            w.writeheader()
            w.writerows(out)
        activos = sum(1 for x in out if x["estado"] == "Active")
        si = sum(1 for x in out if x["veredicto"] == "CONFIRMADO")
        dudosos = sum(1 for x in out if x["veredicto"] == "PROBABLE")
        summary[code] = {
            "listings": len(rows),
            "sin_traducir": len(out),
            "sin_traducir_activos": activos,
            "es": si,
            "probables": dudosos,
            "csv": path,
        }
        log(f"{code}: {len(rows)} listings · {len(out)} sin traducir ({activos} activos, {si} confirmados, {dudosos} probables)")

    lines = [f"# Auditoría de idioma de listings — {DATE}", ""]
    lines.append("| País | Listings | Confirmados sin traducir | Activos | Probables |")
    lines.append("|---|---|---|---|---|---|")
    for code, s in summary.items():
        lines.append(f"| {code} | {s['listings']} | {s['sin_traducir']} | {s['sin_traducir_activos']} | {s['probables']} |")
    lines += ["", "## Cómo se ha calculado", "",
              "- Se descarga el informe oficial `GET_MERCHANT_LISTINGS_ALL_DATA` de cada marketplace.",
              "- **CONFIRMADO**: título o descripción idénticos al listing de ES, o descripción claramente en español.",
              "- **PROBABLE**: título muy parecido al de ES (≥60 %) o descripción en otro idioma distinto del marketplace.",
              "- Se marca como **no traducido** si el título es idéntico al de ES, o si el contenido detectado no es el idioma del país.",
              "- El resto se considera traducido (no se lista).",
              "- Los CSV por país incluyen SKU, ASIN, estado, cantidad, precio, motivo y título."]
    with open(os.path.join(OUTDIR, "resumen.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))
    log(f"Informe: {OUTDIR}/resumen.md")


if __name__ == "__main__":
    main()

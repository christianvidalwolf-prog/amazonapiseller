#!/usr/bin/env python3
"""Añade a stock_cero_skus.txt los rollos de papel de regalo nuevos del catálogo de Amazon.

El papel de regalo en rollo ya no se vende (decisión del 21 dic 2026). La lista es por SKU,
así que un producto dado de alta después se vendería con stock normal: este paso descarga el
catálogo actual de Amazon España, busca por título y añade los que falten antes de generar
STOCK AMZ. Bolsas, cajas, cintas y kits no cuentan.

Uso: detect_gift_wrap.py [--dry-run] [--file catalogo.txt]
"""
import argparse
import csv
import datetime
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from forced_zero_stock import FORCED_ZERO_FILE, is_forced_zero, load_forced_zero_skus

ENV_DIR = os.path.expanduser("~/AMAZON AWS SP-API")
API = "https://sellingpartnerapi-eu.amazon.com"
MARKETPLACE_ES = "A1RKKUPIHCS9HS"
POLL_SECONDS = 10
MAX_WAIT_SECONDS = 900
MAX_NEW_SKUS = 100  # más que esto en un día indica un fallo de detección

ROLL_TITLE = re.compile(
    r"^(?:(?:rocking gifts|vidal regalos)\s+)?"
    r"(?:(?:set|pack|lote|juego)\s+(?:de\s+)?(?:x?\d+x?\s+)?)?"
    r"(?:rollos?\s+(?:de\s+)?)?"
    r"papel\s+(?:[ck]raft\s+)?(?:de\s+|para\s+)?(?:regalos?|envolver)\b",
    re.IGNORECASE,
)


def is_gift_wrap_roll(title: str) -> bool:
    return bool(ROLL_TITLE.match(" ".join(title.split())))


def find_new_rolls(report_text: str, forced: frozenset) -> list:
    """[(sku, título)] de ofertas FBM de papel en rollo que aún no están en la lista."""
    reader = csv.DictReader(report_text.splitlines(), delimiter="\t", quoting=csv.QUOTE_NONE)
    return sorted(
        (row["seller-sku"], row["item-name"].split(" | ")[0].strip())
        for row in reader
        if re.fullmatch(r"\d\S+", row.get("seller-sku") or "")  # descarta padres de variación
        and not (row.get("fulfillment-channel") or "").startswith("AMAZON")
        and is_gift_wrap_roll(row.get("item-name") or "")
        and not is_forced_zero(row["seller-sku"], forced)
    )


def append_rolls(rolls: list, path: str = FORCED_ZERO_FILE) -> None:
    today = datetime.date.today().isoformat()
    lines = [f"{sku}  # {title} (auto {today})\n" for sku, title in rolls]
    with open(path, "r", encoding="utf-8") as f:
        needs_newline = not f.read().endswith("\n")
    with open(path, "a", encoding="utf-8") as f:
        f.write(("\n" if needs_newline else "") + "".join(lines))


def decode(raw: bytes) -> str:
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252", "replace")


def load_env() -> dict:
    env = {}
    for name in (".env", "backend/.env"):
        with open(os.path.join(ENV_DIR, name), encoding="utf-8") as f:
            pairs = [l.strip().split("=", 1) for l in f if "=" in l and not l.lstrip().startswith("#")]
        env = {**env, **{k: v.strip("\"' ") for k, v in pairs}}
    return env


def get_token(env: dict) -> str:
    def pick(part):
        return next(v for k, v in env.items() if part in k.upper() and v)

    body = urllib.parse.urlencode({
        "grant_type": "refresh_token", "refresh_token": pick("REFRESH"),
        "client_id": pick("CLIENT_ID"), "client_secret": pick("CLIENT_SECRET"),
    }).encode()
    with urllib.request.urlopen("https://api.amazon.com/auth/o2/token", body, timeout=30) as r:
        return json.load(r)["access_token"]


def api(token: str, method: str, path: str, body=None) -> dict:
    req = urllib.request.Request(
        API + path, method=method, data=json.dumps(body).encode() if body else None,
        headers={"x-amz-access-token": token, "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def download_catalog() -> str:
    token = get_token(load_env())
    report_id = api(token, "POST", "/reports/2021-06-30/reports", {
        "reportType": "GET_MERCHANT_LISTINGS_ALL_DATA", "marketplaceIds": [MARKETPLACE_ES]})["reportId"]
    deadline = time.monotonic() + MAX_WAIT_SECONDS
    while time.monotonic() < deadline:
        time.sleep(POLL_SECONDS)
        report = api(token, "GET", f"/reports/2021-06-30/reports/{report_id}")
        status = report["processingStatus"]
        if status == "DONE":
            break
        if status in ("FATAL", "CANCELLED"):
            raise RuntimeError(f"Informe de catálogo {status}")
    else:
        raise TimeoutError("Amazon no terminó el informe de catálogo a tiempo")
    doc = api(token, "GET", f"/reports/2021-06-30/documents/{report['reportDocumentId']}")
    with urllib.request.urlopen(doc["url"], timeout=180) as r:
        raw = r.read()
    return decode(gzip.decompress(raw) if doc.get("compressionAlgorithm") == "GZIP" else raw)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--file", help="catálogo ya descargado")
    args = parser.parse_args()
    try:
        if args.file:
            with open(args.file, "rb") as f:
                text = decode(f.read())
        else:
            text = download_catalog()
        rolls = find_new_rolls(text, load_forced_zero_skus())
    except (urllib.error.URLError, OSError, RuntimeError, KeyError, StopIteration) as error:
        print(f"Gift wrap detection failed, list unchanged: {error!r}")
        return 1
    for sku, title in rolls:
        print(f"  new gift wrap roll: {sku}  {title}")
    if len(rolls) > MAX_NEW_SKUS:
        print(f"{len(rolls)} new rolls is suspicious; list unchanged, review by hand.")
        return 1
    if rolls and not args.dry_run:
        append_rolls(rolls)
    print(f"Gift wrap rolls {'found' if args.dry_run else 'added'}: {len(rolls)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

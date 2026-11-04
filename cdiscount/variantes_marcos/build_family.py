#!/usr/bin/env python3
"""Builds the ROCKING GIFTS photo-frame family (309413CLM-309420CLM) for Cdiscount.

Octopia v2 has no parent fiche: the family is the set of products sharing
`variantGroupReference`. Every child is a full product plus its own offer.

Modes:
  --dry-run (default)  Writes payload_products.json, payload_offers.json and
                       dryrun_report.md. Only GET calls (Octopia + image URLs).
  --apply              POST /products-integration, waits for `Integrated` per item
                       in /products-integration-reports, and only then upserts the
                       offers of the integrated items. Writes to production.
  --only SKU1,SKU2     Restricts both modes to those SKUs (pilot).

Credentials are read from cdiscount/.env (and the .env files cdiscount_client.py
loads); nothing secret lives in this file.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

import requests
from dotenv import load_dotenv

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent
load_dotenv(HERE.parent / ".env")  # cdiscount/.env holds CDISCOUNT_CLIENT_ID/SECRET
sys.path.insert(0, str(REPO_ROOT))
from cdiscount_client import API_BASE_URL, CdiscountClient  # noqa: E402

STOCK_DIR = Path(os.getenv("STOCK_DIR", Path.home() / "Stock"))
PRODUCTS_JSON = HERE / "payload_products.json"
OFFERS_JSON = HERE / "payload_offers.json"
REPORT_MD = HERE / "dryrun_report.md"
APPLY_LOG = HERE / "apply_log.json"

CATEGORY_CODE = "0C0H01"  # CADRE PHOTO (isVariant=false, no mandatory properties)
VARIANT_GROUP = "RG-MARCO-CLASICO-FILETE"
BRAND = "ROCKING GIFTS"
TITLE_MAX = 132

# Stock: same rule as ~/Stock/update_cdisc_stock.py for dcasa (DC/CLM): <=3 -> 0.
# Cap at 99, the cap the Amazon FBM feed and prestashop/pipeline use for dropshipping stock.
DCASA_MIN_STOCK = 3
STOCK_CAP = 99

# Price: no Cdiscount price rule is coded in the repo (cdisc precio.xlsx is maintained by
# hand). If the SKU already has a live Cdiscount offer its price is kept, so an upsert never
# reprices it; otherwise the Amazon ES price is used and flagged PENDIENTE.
PRICE_LIVE = "precio de la oferta Cdiscount actual (sin cambio)"
PRICE_PENDING = "PENDIENTE: precio Amazon ES, falta regla Cdiscount"

# Offer terms copied from cdiscount_client.py upload_offer_requests.
OFFER_TAXES = [
    {"code": "vat", "type": "Rate", "value": 0.2},
    {"code": "ecoTax", "type": "Amount", "value": 0.0},
    {"code": "deaTax", "type": "Amount", "value": 0.0},
]
DELIVERY_MODES = [
    {"code": "THD", "cost": 4.99, "additionalCost": 0.0},
    {"code": "NTHD", "cost": 4.99, "additionalCost": 0.0},
]
PREPARATION_TIME = 2

# One row per child. Sources: familia_propuesta.md / marcos_candidatos.csv (EAN, ASIN,
# ES price, image), ~/Stock/DataWeb20261021.csv (outer size and weight: LARGO x ALTO x
# ANCHO, PESO), Amazon FR catalog (colour naming).
COLOURS = {
    "MARRON": {"main": "Marron", "label": "marron et doré", "free": "Marron et doré"},
    "VERT": {"main": "Vert", "label": "vert et beige", "free": "Vert et beige"},
}
SIZES = {
    "10x15": {"photo": "10 x 15 cm", "outer": (14.8, 19.8), "weight": 0.23},
    "13x18": {"photo": "13 x 18 cm", "outer": (17.8, 22.5), "weight": 0.31},
    "15x20": {"photo": "15 x 20 cm", "outer": (19.8, 24.8), "weight": 0.36},
    "20x25": {"photo": "20 x 25 cm", "outer": (24.8, 29.8), "weight": 0.52},
}
FRAME_DEPTH_CM = 1.9
IMG = "https://m.media-amazon.com/images/I/{}.jpg"
CHILDREN = [
    {"sku": "309413CLM", "ean": "8435767720991", "asin": "B0D47SDGBK", "size": "10x15", "colour": "MARRON", "price_es": 12.85, "image": IMG.format("51xuatuCAML")},
    {"sku": "309414CLM", "ean": "8435767721189", "asin": "B0D47QWY9Q", "size": "13x18", "colour": "MARRON", "price_es": 13.65, "image": IMG.format("51KgodrC5EL")},
    {"sku": "309415CLM", "ean": "8435767721400", "asin": "B0D47RPZGT", "size": "15x20", "colour": "MARRON", "price_es": 15.45, "image": IMG.format("512oXfDc13L")},
    {"sku": "309416CLM", "ean": "8435767721592", "asin": "B0D47STGKG", "size": "20x25", "colour": "MARRON", "price_es": 17.25, "image": IMG.format("51e6waNs33L")},
    {"sku": "309417CLM", "ean": "8435767721004", "asin": "B0D47QR4DV", "size": "10x15", "colour": "VERT", "price_es": 12.85, "image": IMG.format("41SMsvZb3iL")},
    {"sku": "309418CLM", "ean": "8435767721196", "asin": "B0D47SG29Q", "size": "13x18", "colour": "VERT", "price_es": 13.65, "image": IMG.format("5196bV2BcWL")},
    {"sku": "309419CLM", "ean": "8435767721417", "asin": "B0D47T8NVP", "size": "15x20", "colour": "VERT", "price_es": 15.45, "image": IMG.format("51xuVUZPc8L")},
    {"sku": "309420CLM", "ean": "8435767721608", "asin": "B0D47RLDRS", "size": "20x25", "colour": "VERT", "price_es": 17.25, "image": IMG.format("51ZWIuTirmL")},
]

# Common to the whole family: no size or colour, so it stays valid for every child.
DESCRIPTION = (
    "Cadre photo ROCKING GIFTS de style classique, en plastique effet bois avec un fin filet "
    "doré intérieur qui rappelle les moulures traditionnelles. Le cadre se pose sur un meuble, "
    "une étagère ou un bureau grâce à son pied chevalet, ou s'accroche au mur avec son attache "
    "murale, en format portrait ou paysage. Léger et résistant, il convient aux photos de "
    "famille, de mariage, de voyage ou aux souvenirs d'enfance, et s'intègre aussi bien dans un "
    "intérieur traditionnel que contemporain. Une idée cadeau simple pour un anniversaire, la "
    "fête des mères ou des pères. Disponible en plusieurs formats de photo et coloris de la "
    "même collection."
)


def ean13_ok(ean: str) -> bool:
    if len(ean) != 13 or not ean.isdigit():
        return False
    total = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(ean[:12]))
    return (10 - total % 10) % 10 == int(ean[12])


def fmt_cm(value: float) -> str:
    return f"{value:g}".replace(".", ",")


def build_title(child: dict) -> str:
    size = SIZES[child["size"]]["photo"]
    colour = COLOURS[child["colour"]]["label"]
    title = f"Cadre photo {size} classique en plastique effet bois {colour}, à poser ou à suspendre - ROCKING GIFTS"
    if len(title) <= TITLE_MAX:
        return title
    return title[:TITLE_MAX].rsplit(" ", 1)[0]


def build_attributes(child: dict) -> list[dict]:
    size = SIZES[child["size"]]
    colour = COLOURS[child["colour"]]
    width, height = size["outer"]
    attrs = {
        "36613": [size["photo"]],
        "3264": [colour["main"]],
        "3263": [colour["free"]],
        "36612": ["1 photo"],
        "24062": ["Plastique - Résine"],
        "40267": ["A poser"],
        "24063": ["Rectangulaire"],
        "35522": ["Classique - Intemporel"],
        "9465": [f"{fmt_cm(width)} x {fmt_cm(height)} x {fmt_cm(FRAME_DEPTH_CM)} cm"],
        "36904": ["Effet bois avec filet doré"],
        "47456": [BRAND],
    }
    # GPSR address/e-mail are not stored anywhere in the repo: only sent when provided.
    for ref, env_name in (("47457", "CDISCOUNT_GPSR_ADDRESS"), ("47458", "CDISCOUNT_GPSR_EMAIL")):
        value = os.getenv(env_name, "").strip()
        if value:
            attrs[ref] = [value]
    return [{"propertyReference": ref, "values": values} for ref, values in attrs.items()]


def build_product(child: dict) -> dict:
    return {
        "gtin": child["ean"],
        "sellerProductReference": child["sku"],
        "variantGroupReference": VARIANT_GROUP,
        "title": build_title(child),
        "description": DESCRIPTION,
        "brand": BRAND,
        "categoryCode": CATEGORY_CODE,
        "sellerPictureUrls": [{"index": 1, "url": child["image"]}],
        "attributes": build_attributes(child),
    }


def latest_dcasa_file() -> Path | None:
    files = sorted(STOCK_DIR.glob("DataWeb*.csv"))
    return files[-1] if files else None


def load_dcasa_stock() -> tuple[dict[str, int], str]:
    path = latest_dcasa_file()
    if not path:
        return {}, "no DataWeb*.csv in ~/Stock"
    import pandas as pd

    df = pd.read_csv(path, sep=";", encoding="latin-1", on_bad_lines="skip", dtype=str)
    df.columns = [c.strip() for c in df.columns]
    stock = {}
    for code, raw in zip(df["CODIGO"], df["STOCK_DISPONIBLE"]):
        try:
            stock[str(code).strip().upper().removesuffix(".0")] = int(float(str(raw).replace(",", ".")))
        except ValueError:
            continue
    return stock, path.name


def offer_quantity(raw_stock: int) -> int:
    return min(raw_stock, STOCK_CAP) if raw_stock > DCASA_MIN_STOCK else 0


def offer_price(child: dict, live_offer: dict) -> tuple[float, str]:
    if live_offer.get("exists") and live_offer.get("price"):
        return float(live_offer["price"]), PRICE_LIVE
    return child["price_es"], PRICE_PENDING


def build_offer(child: dict, quantity: int, price: float) -> dict:
    return {
        "sellerExternalReference": child["sku"],
        "product": {"gtin": child["ean"]},
        "condition": "New",
        "price": {"price": round(price, 2), "currencyCode": "EUR", "taxes": OFFER_TAXES},
        "quantity": int(quantity),
        "preparationTime": PREPARATION_TIME,
        "deliveryModes": DELIVERY_MODES,
    }


# ---------------------------------------------------------------- validations (GET only)

def fetch_category_choices(client: CdiscountClient) -> dict[str, dict]:
    res = requests.get(
        f"{API_BASE_URL}/categories/{CATEGORY_CODE}/properties",
        headers=client.get_headers(accept_language="fr-FR"),
        timeout=30,
    )
    res.raise_for_status()
    return {p["propertyReference"]: p for p in res.json().get("items", [])}


def check_choices(product: dict, props: dict[str, dict]) -> list[str]:
    problems = []
    for attr in product["attributes"]:
        prop = props.get(attr["propertyReference"])
        if not prop:
            problems.append(f"{attr['propertyReference']} no existe en {CATEGORY_CODE}")
            continue
        if len(attr["values"]) > 1 and not prop.get("isMultiple"):
            problems.append(f"{attr['propertyReference']} no admite varios valores")
        choices = prop.get("choices") or []
        if prop.get("isRanged") and choices:
            bad = [v for v in attr["values"] if v not in choices]
            if bad:
                problems.append(f"{attr['propertyReference']} ({prop.get('label')}): {bad} fuera de la lista")
    return problems


def image_size(content: bytes) -> tuple[int, int] | None:
    try:
        from PIL import Image

        return Image.open(io.BytesIO(content)).size
    except Exception:
        return None


def check_image(url: str) -> dict:
    result = {"url": url, "head": None, "redirect": False, "size": None, "bytes": None, "ok": False}
    try:
        head = requests.head(url, timeout=20, allow_redirects=False)
        result["head"] = head.status_code
        result["redirect"] = 300 <= head.status_code < 400
        body = requests.get(url, timeout=30)
        result["bytes"] = len(body.content)
        result["size"] = image_size(body.content)
    except requests.RequestException as exc:
        result["error"] = str(exc)
        return result
    width, height = result["size"] or (0, 0)
    result["ok"] = (
        result["head"] == 200
        and 500 <= min(width, height)
        and max(width, height) <= 3000
        and result["bytes"] <= 5 * 1024 * 1024
    )
    return result


def lookup_gtin(client: CdiscountClient, ean: str) -> dict:
    res = requests.get(
        f"{API_BASE_URL}/products",
        params={"gtin": ean},
        headers=client.get_headers(accept_language="fr-FR"),
        timeout=30,
    )
    if res.status_code != 200:
        return {"status": res.status_code, "exists": None, "error": res.text[:200]}
    items = [i for i in res.json().get("items", []) if str(i.get("gtin")) == ean]
    if not items:
        return {"status": 200, "exists": False}
    item = items[0]
    return {
        "status": 200,
        "exists": True,
        "reference": item.get("reference"),
        "label": item.get("label"),
        "categoryCode": item.get("categoryCode") or (item.get("category") or {}).get("reference"),
        "brand": item.get("brand") if isinstance(item.get("brand"), str) else (item.get("brand") or {}).get("name"),
        "variantGroupReference": item.get("variantGroupReference"),
    }


def lookup_offer(client: CdiscountClient, sku: str) -> dict:
    res = requests.get(
        f"{API_BASE_URL}/offers",
        params={"salesChannelId": client.sales_channel_id, "sellerExternalReferences": sku},
        headers=client.get_headers(),
        timeout=30,
    )
    if res.status_code != 200:
        return {"status": res.status_code, "exists": None}
    items = [i for i in res.json().get("items", []) if i.get("sellerExternalReference") == sku]
    if not items:
        return {"status": 200, "exists": False}
    item = items[0]
    delivery = (item.get("deliveryOffers") or [{}])[0]
    return {
        "status": 200,
        "exists": True,
        "state": item.get("offerState"),
        "price": (item.get("integrationPrice") or item.get("facialPrice") or {}).get("price"),
        "quantity": delivery.get("quantity"),
        "preparationTime": delivery.get("preparationTime"),
    }


# ---------------------------------------------------------------- report

def mark(ok: bool | None) -> str:
    return "OK" if ok else ("?" if ok is None else "FALLA")


def write_report(rows: list[dict], meta: dict) -> None:
    lines = [
        "# Dry-run: familia de marcos ROCKING GIFTS para Cdiscount",
        "",
        f"Generado: {meta['generated']} con `build_family.py --dry-run`. Solo lecturas (GET a Octopia y a las URLs de imagen); no se ha escrito nada en Cdiscount.",
        "",
        f"- `variantGroupReference`: `{VARIANT_GROUP}` (modelo de la línea \"Vintage Bicolor\" de dcasa: marco clásico con filete). Es un valor propio y estable; no se usa el ASIN porque en Amazon estos 8 hijos no tienen ASIN padre.",
        f"- Categoría: `{CATEGORY_CODE}` CADRE PHOTO. `isVariant=false` y sin propiedades `isVariation`, así que el agrupador puede no mostrar selector en cdiscount.fr; por eso cada título lleva tamaño y color.",
        f"- Stock: `{meta['stock_file']}` (dcasa), regla de `update_cdisc_stock.py` (≤{DCASA_MIN_STOCK} → 0) y tope {STOCK_CAP}.",
        "- Precio: no hay regla Cdiscount en el código. Si el SKU ya tiene oferta en Cdiscount se mantiene su precio (columna Precio = `vivo`); si no, se usa el precio Amazon ES marcado `PENDIENTE`.",
        f"- GPSR: `47456` = {BRAND}. Dirección (`47457`) y e-mail (`47458`) del fabricante: {meta['gpsr']}.",
        f"- Propiedades de la categoría leídas en vivo: {meta['props_count']}.",
        "",
        "## Validaciones por hijo",
        "",
        "| SKU | EAN | Checksum | Título (long.) | Imagen HEAD/px | Choices | Ficha en Cdiscount (`GET /products?gtin=`) | Oferta existente (precio / stock / prep.) | Precio payload (ES) | Stock dcasa → payload |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        img = r["image"]
        size = "x".join(map(str, img["size"])) if img["size"] else "?"
        gt = r["gtin"]
        if gt["exists"]:
            gtin_cell = f"SÍ `{gt.get('reference')}` cat `{gt.get('categoryCode')}` grupo `{gt.get('variantGroupReference')}`"
        else:
            gtin_cell = "no" if gt["exists"] is False else f"? (HTTP {gt['status']})"
        of = r["offer_live"]
        offer_cell = f"SÍ {of.get('state')} {of.get('price')} € / {of.get('quantity')} / {of.get('preparationTime')} d" if of["exists"] else ("no" if of["exists"] is False else f"? (HTTP {of['status']})")
        lines.append(
            f"| {r['sku']} | {r['ean']} | {mark(r['ean_ok'])} | {mark(r['title_ok'])} ({r['title_len']}) "
            f"| {mark(img['ok'])} {img['head']}/{size} | {mark(not r['choice_problems'])} | {gtin_cell} | {offer_cell} "
            f"| {r['price']:.2f} {'vivo' if r['price_source'] == PRICE_LIVE else 'PENDIENTE'} ({r['price_es']:.2f}) | {r['raw_stock']} → {r['quantity']} |"
        )
    problems = [(r["sku"], p) for r in rows for p in r["choice_problems"]]
    lines += ["", "## Títulos", ""]
    lines += [f"- `{r['sku']}`: {r['title']}" for r in rows]
    if problems:
        lines += ["", "## Problemas de choices", ""] + [f"- {sku}: {p}" for sku, p in problems]
    existing = [r["sku"] for r in rows if r["gtin"]["exists"]]
    other_category = ", ".join(
        f"{r['sku']} ({r['gtin'].get('categoryCode')})"
        for r in rows
        if r["gtin"].get("exists") and r["gtin"].get("categoryCode") != CATEGORY_CODE
    ) or "ninguna"
    lines += [
        "",
        "## Lectura del resultado",
        "",
        f"- {meta['all_ok']} de {len(rows)} hijos pasan EAN, título, imagen y choices.",
        f"- {len(existing)} de {len(rows)} EAN ya tienen ficha en Cdiscount. Con `--apply` el envío de esos será una `Modification` de la ficha existente (añade `variantGroupReference` y atributos) si somos sus creadores; si no lo somos, Octopia ignorará el contenido y solo valdrá la oferta.",
        f"- {sum(1 for r in rows if r['offer_live']['exists'])} de {len(rows)} SKU ya tienen oferta en Cdiscount (contradice `familia_propuesta.md`, que los daba por ausentes porque miró `cdisc precio.xlsx`). El payload mantiene su precio vivo para no rebajarlos al precio ES.",
        f"- Fichas en otra categoría que `{CATEGORY_CODE}`: {other_category}. El envío pide `{CATEGORY_CODE}`; Octopia decide si recategoriza.",
        "- `--apply` solo crea la oferta de un hijo cuando su ficha sale `Integrated` en `/products-integration-reports`; los demás quedan en `apply_log.json` para reintentar.",
        "",
        "## Comando para el piloto (2 hijos, uno de cada color)",
        "",
        "```bash",
        "cd /Users/christianvidalwolf/orca/amazonapiseller",
        "python3 cdiscount/variantes_marcos/build_family.py --apply --only 309413CLM,309417CLM",
        "```",
        "",
        "Escribe en producción (Octopia no tiene sandbox v2) y requiere autorización explícita. Con fichas y ofertas ya existentes, el piloto mide sobre todo si `variantGroupReference` agrupa en una categoría no variante; el upsert de ofertas mantiene el precio vivo y solo cambiaría el plazo de preparación (vivo vs. payload) si difieren.",
        "",
    ]
    REPORT_MD.write_text("\n".join(lines), encoding="utf-8")


# ---------------------------------------------------------------- apply (production writes)

def wait_for_products(client: CdiscountClient, package_id: str, gtins: set[str], max_wait: int) -> dict[str, dict]:
    """Polls the integration report until every gtin has a final status or time runs out."""
    final = {"Integrated", "Refused"}
    seen: dict[str, dict] = {}
    deadline = time.time() + max_wait
    while time.time() < deadline:
        time.sleep(20)
        res = requests.get(
            f"{API_BASE_URL}/products-integration-reports",
            params={"packageId": package_id},
            headers=client.get_headers(accept_language="fr-FR"),
            timeout=30,
        )
        if res.status_code != 200:
            print(f"  report HTTP {res.status_code}: {res.text[:200]}")
            continue
        for item in res.json().get("items", []):
            if item.get("packageId") == package_id and str(item.get("gtin")) in gtins:
                seen[str(item["gtin"])] = {
                    "status": item.get("status"),
                    "operationType": item.get("operationType"),
                    "errors": item.get("errors"),
                    "warnings": item.get("warnings"),
                }
        pending = [g for g in gtins if seen.get(g, {}).get("status") not in final]
        print(f"  {len(gtins) - len(pending)}/{len(gtins)} con estado final")
        if not pending:
            break
    return seen


def apply(children: list[dict], products: list[dict], offers: list[dict], max_wait: int) -> None:
    client = CdiscountClient()
    log: dict = {"started": datetime.now().isoformat(timespec="seconds"), "skus": [c["sku"] for c in children]}
    print(f"POST /products-integration con {len(products)} productos...")
    package_id = client.create_products(products)
    if not package_id:
        raise SystemExit("products-integration no devolvió packageId")
    log["productPackageId"] = package_id
    print(f"  packageId {package_id}; esperando el informe (máx. {max_wait}s)")
    report = wait_for_products(client, package_id, {p["gtin"] for p in products}, max_wait)
    log["productReport"] = report
    integrated = {g for g, r in report.items() if r.get("status") == "Integrated"}
    ready_offers = [o for o in offers if o["product"]["gtin"] in integrated]
    print(f"  Integrated: {len(integrated)}/{len(products)}")
    if ready_offers:
        offer_package = client.create_offer_package("Upsert")
        res = requests.post(
            f"{API_BASE_URL}/offer-packages/{offer_package}/offer-requests",
            headers=client.get_headers(),
            json=ready_offers,
            timeout=30,
        )
        if res.status_code not in (200, 201, 202, 204):
            raise SystemExit(f"offer-requests HTTP {res.status_code}: {res.text[:300]}")
        if not client.finalize_offer_package(offer_package):
            raise SystemExit(f"no se pudo poner Ready el paquete {offer_package}")
        log["offerPackageId"] = offer_package
        log["offerResults"] = client.wait_for_offer_package_results(offer_package, max_wait_sec=max_wait)
    log["pendingOrRefused"] = [c["sku"] for c in children if c["ean"] not in integrated]
    APPLY_LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Log en {APPLY_LOG}")


# ---------------------------------------------------------------- main

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", default=True, help="solo JSON + validaciones (por defecto)")
    mode.add_argument("--apply", action="store_true", help="POST productos, espera Integrated, luego ofertas")
    parser.add_argument("--only", default="", help="SKUs separados por comas (piloto)")
    parser.add_argument("--max-wait", type=int, default=900, help="segundos máx. esperando informes en --apply")
    return parser.parse_args()


def select_children(only: str) -> list[dict]:
    if not only:
        return CHILDREN
    wanted = {s.strip().upper() for s in only.split(",") if s.strip()}
    unknown = wanted - {c["sku"] for c in CHILDREN}
    if unknown:
        raise SystemExit(f"SKUs fuera de la familia: {sorted(unknown)}")
    return [c for c in CHILDREN if c["sku"] in wanted]


def main() -> None:
    args = parse_args()
    children = select_children(args.only)
    stock, stock_file = load_dcasa_stock()
    products = [build_product(c) for c in children]
    raw_stocks = {c["sku"]: stock.get(c["sku"].removesuffix("CLM"), 0) for c in children}
    client = CdiscountClient()
    live_offers = {c["sku"]: lookup_offer(client, c["sku"]) for c in children}
    prices = {c["sku"]: offer_price(c, live_offers[c["sku"]]) for c in children}
    offers = [build_offer(c, offer_quantity(raw_stocks[c["sku"]]), prices[c["sku"]][0]) for c in children]

    PRODUCTS_JSON.write_text(json.dumps({"products": products}, ensure_ascii=False, indent=2), encoding="utf-8")
    OFFERS_JSON.write_text(json.dumps(offers, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(products)} productos -> {PRODUCTS_JSON.name}; {len(offers)} ofertas -> {OFFERS_JSON.name}")

    if args.apply:
        apply(children, products, offers, args.max_wait)
        return

    props = fetch_category_choices(client)
    rows = []
    for child, product, offer in zip(children, products, offers):
        title = product["title"]
        row = {
            "sku": child["sku"],
            "ean": child["ean"],
            "ean_ok": ean13_ok(child["ean"]) and isinstance(product["gtin"], str),
            "title": title,
            "title_len": len(title),
            "title_ok": len(title) <= TITLE_MAX and title.startswith("Cadre photo"),
            "image": check_image(child["image"]),
            "choice_problems": check_choices(product, props),
            "gtin": lookup_gtin(client, child["ean"]),
            "offer_live": live_offers[child["sku"]],
            "price": offer["price"]["price"],
            "price_source": prices[child["sku"]][1],
            "price_es": child["price_es"],
            "raw_stock": raw_stocks[child["sku"]],
            "quantity": offer["quantity"],
        }
        rows.append(row)
        print(f"  {row['sku']}: ean {mark(row['ean_ok'])}, título {mark(row['title_ok'])}, imagen {mark(row['image']['ok'])}, "
              f"choices {mark(not row['choice_problems'])}, ficha {'sí' if row['gtin']['exists'] else row['gtin']['exists']}")
        time.sleep(0.3)

    all_ok = sum(1 for r in rows if r["ean_ok"] and r["title_ok"] and r["image"]["ok"] and not r["choice_problems"])
    gpsr_missing = [n for n in ("CDISCOUNT_GPSR_ADDRESS", "CDISCOUNT_GPSR_EMAIL") if not os.getenv(n)]
    meta = {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "stock_file": stock_file,
        "props_count": len(props),
        "all_ok": all_ok,
        "gpsr": "PENDIENTE (no están en el repo; definir " + ", ".join(gpsr_missing) + ")" if gpsr_missing else "desde el entorno",
    }
    write_report(rows, meta)
    print(f"{all_ok}/{len(rows)} hijos sin problemas. Informe: {REPORT_MD.name}")


if __name__ == "__main__":
    main()

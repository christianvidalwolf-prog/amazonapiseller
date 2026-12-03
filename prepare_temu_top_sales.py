#!/usr/bin/env python3
"""Prepara un informe JSON de los 50 SKU vendidos más recientemente en Amazon ES.

La utilidad es deliberadamente de solo lectura: no llama a ningún endpoint de
creación de Temu. El informe sirve para completar categorías/atributos Temu y
revisar bloqueos antes de habilitar publicaciones.
"""
from __future__ import annotations

import csv
import json
import os
import re
import sys
from pathlib import Path

import requests

from temu_api import TemuApi
from auth import get_access_token, get_base_url

ROOT = Path(__file__).resolve().parent
SALES = ROOT / "ventas_2026.csv"
OUT = ROOT / "data" / "temu_top_sales_50.json"


def env() -> dict[str, str]:
    result: dict[str, str] = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            result.setdefault(key.strip(), value.strip().strip('"').strip("'"))
    return result


def selected_sales() -> list[dict[str, str]]:
    with SALES.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter=";"))
    rows = [r for r in rows if r.get("sales-channel") == "Amazon.es" and r.get("sku") and r.get("asin")]
    rows.sort(key=lambda row: row.get("purchase-date", ""), reverse=True)
    seen: set[str] = set()
    result = []
    for row in rows:
        if row["sku"] in seen:
            continue
        seen.add(row["sku"])
        result.append(row)
        if len(result) == 50:
            break
    return result


class PrestaShop:
    def __init__(self, config: dict[str, str]):
        self.base = config["PS_URL"].rstrip("/") + "/api"
        self.key = config["PS_API_KEY"]
        self.session = requests.Session()
        self.session.headers["User-Agent"] = "temu-catalog-preparer/1.0"

    def get(self, resource: str, params: dict[str, str]) -> dict:
        params = {"output_format": "JSON", **params}
        response = self.session.get(self.base + "/" + resource, params=params,
                                    auth=(self.key, ""), timeout=45)
        if response.status_code == 401:
            params["ws_key"] = self.key
            response = self.session.get(self.base + "/" + resource, params=params, timeout=45)
        response.raise_for_status()
        return response.json() if response.text.strip() not in ("", "[]") else {}

    def product_by_reference(self, reference: str) -> list[dict]:
        return self.get("products", {
            "filter[reference]": f"[{reference}]",
            "display": "[id,reference,name,price,active,ean13,weight,description,description_short]",
        }).get("products", [])

    def stock(self, product_id: str) -> list[dict]:
        return self.get("stock_availables", {
            "filter[id_product]": f"[{product_id}]",
            "display": "[id,id_product,quantity,out_of_stock]",
        }).get("stock_availables", [])


class AmazonCatalog:
    def __init__(self, config: dict[str, str]):
        self.base = get_base_url()
        self.token = get_access_token()
        self.marketplace = config.get("SP_API_MARKETPLACE_IDS", "A1RKKUPIHCS9HS").split(",")[0].strip()
        self.session = requests.Session()

    def identifiers(self, asin: str) -> list[str]:
        response = self.session.get(
            f"{self.base}/catalog/2022-04-01/items/{asin}",
            headers={"x-amz-access-token": self.token},
            params={"marketplaceIds": self.marketplace, "includedData": "identifiers"},
            timeout=45,
        )
        if response.status_code == 401:
            self.token = get_access_token()
            response = self.session.get(
                f"{self.base}/catalog/2022-04-01/items/{asin}",
                headers={"x-amz-access-token": self.token},
                params={"marketplaceIds": self.marketplace, "includedData": "identifiers"},
                timeout=45,
            )
        response.raise_for_status()
        values = []
        for block in response.json().get("identifiers", []):
            for identifier in block.get("identifiers", []):
                if identifier.get("identifierType") in {"EAN", "GTIN", "UPC"}:
                    values.append(identifier.get("identifier"))
        return [value for value in values if value]


def main() -> int:
    config = env()
    shop = PrestaShop(config)
    amazon = AmazonCatalog(config)
    temu = TemuApi(config)
    freight = temu.freight_templates().get("result", {}).get("templateList", [])
    report = []
    for sale in selected_sales():
        matches = shop.product_by_reference(sale["sku"])
        resolved_by_ean = None
        if len(matches) != 1:
            for ean in amazon.identifiers(sale["asin"]):
                ean_matches = shop.get("products", {
                    "filter[ean13]": f"[{ean}]",
                    "display": "[id,reference,name,price,active,ean13,weight,description,description_short]",
                }).get("products", [])
                if len(ean_matches) == 1:
                    resolved_by_ean = ean_matches[0]
                    break
            if resolved_by_ean is not None:
                matches = [resolved_by_ean]
        item = {"sku": sale["sku"], "asin": sale["asin"],
                "purchase_date": sale.get("purchase-date"),
                "product_name": sale.get("product-name"),
                "status": "blocked", "reasons": []}
        if len(matches) != 1:
            item["reasons"].append("prestashop_reference_ambiguous_or_missing")
        else:
            product = matches[0]
            if product.get("reference") != sale["sku"]:
                item["resolved_by"] = "amazon_ean"
            item["prestashop"] = {"product": product, "stock": shop.stock(product["id"])}
            if not item["prestashop"]["stock"]:
                item["reasons"].append("prestashop_stock_missing")
            if len(item["reasons"]) == 0:
                try:
                    recommendation = temu.category_recommend(
                        item["product_name"],
                        (product.get("description_short") or "")
                        if isinstance(product.get("description_short"), str)
                        else "",
                    ).get("result", {})
                    item["temu_category_recommendation"] = recommendation
                    cat_ids = recommendation.get("catIdList", [])
                    if not cat_ids:
                        item["reasons"].append("temu_category_not_recommended")
                    else:
                        template = temu.category_template(int(cat_ids[0])).get("result", {})
                        info = template.get("templateInfo", {})
                        properties = info.get("goodsProperties") or []
                        item["temu_template"] = {
                            "cat_id": int(cat_ids[0]),
                            "input_max_spec_num": template.get("inputMaxSpecNum"),
                            "required_properties": [p.get("name") for p in properties if p.get("required")],
                            "property_names": [p.get("name") for p in properties],
                        }
                except Exception as exc:
                    item["reasons"].append(f"temu_read_error:{str(exc)[:180]}")
                if len(item["reasons"]) == 0:
                    item["status"] = "needs_payload_and_compliance_validation"
        item["temu_freight_templates"] = freight
        report.append(item)
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    counts = {}
    for item in report:
        counts[item["status"]] = counts.get(item["status"], 0) + 1
    print(json.dumps({"output": str(OUT), "count": len(report), "statuses": counts}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

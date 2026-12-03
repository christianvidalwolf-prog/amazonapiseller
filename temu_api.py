"""Minimal signed, read-oriented Temu EU API client."""
from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import requests


def load_env() -> dict[str, str]:
    values: dict[str, str] = {}
    for line in (Path(__file__).resolve().parent / ".env").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


class TemuApi:
    def __init__(self, values: dict[str, str] | None = None):
        values = values or load_env()
        self.url = values["TEMU_API_BASE_URL"]
        self.app_key = values["TEMU_APP_KEY"]
        self.app_secret = values["TEMU_APP_SECRET"]
        self.access_token = values["TEMU_ACCESS_TOKEN"]
        self.session = requests.Session()
        self.session.headers["Content-Type"] = "application/json"

    def call(self, api_type: str, **params):
        body = {
            "access_token": self.access_token,
            "app_key": self.app_key,
            "data_type": "JSON",
            "timestamp": str(int(time.time())),
            "type": api_type,
            "version": "V1",
            **params,
        }
        def sign_value(value):
            if isinstance(value, (dict, list)):
                return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            return str(value)

        raw = "".join(key + sign_value(body[key]) for key in sorted(body))
        body["sign"] = hashlib.md5((self.app_secret + raw + self.app_secret).encode()).hexdigest().upper()
        response = self.session.post(self.url, json=body, timeout=45)
        response.raise_for_status()
        payload = response.json()
        if not payload.get("success"):
            raise RuntimeError(f"Temu {api_type}: {payload.get('errorCode')} {payload.get('errorMsg')}")
        return payload

    def category_recommend(self, name: str, description: str = "") -> dict:
        return self.call("bg.local.goods.category.recommend", goodsName=name[:200],
                         goodsDescription=description[:1000])

    def category_template(self, cat_id: int) -> dict:
        return self.call("bg.local.goods.template.get", catId=cat_id)

    def freight_templates(self) -> dict:
        return self.call("bg.freight.template.list.query")

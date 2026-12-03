#!/usr/bin/env python3
"""
Valores automáticos para las propiedades obligatorias que Cdiscount reclama (ER400-6067).

Se consulta la definición de la propiedad en la categoría (GET /categories/{ref}/properties)
y se elige el valor:
  - Lista cerrada: la opción que aparezca en la talla/título del producto; si no,
    "Taille unique" (u otra opción neutra); si no, la primera opción de la lista.
  - Texto libre de color: el color deducido del título (lo pasa quien llama).
  - Otro texto libre: el dato de Amazon con ese nombre, o un extracto del título.
"""

from __future__ import annotations

import re

import requests

API_BASE = "https://api.octopia-io.net/seller/v2"
NEUTRAL_CHOICES = ("taille unique", "unique", "tu", "standard", "universel", "autre", "non précisé")
FALLBACK_SIZE_CHOICES = ("m", "39/42", "36/41")
FREE_TEXT_MAX = 60

_PROPERTIES_CACHE = {}


def category_properties(client, category_code: str) -> dict:
    """{propertyReference: definición} de la categoría, cacheado por ejecución."""
    if not category_code:
        return {}
    if category_code not in _PROPERTIES_CACHE:
        try:
            res = requests.get(f"{API_BASE}/categories/{category_code}/properties",
                               headers=client.get_headers(), timeout=25)
            items = res.json().get("items", []) if res.status_code == 200 else []
        except Exception:
            items = []
        _PROPERTIES_CACHE[category_code] = {str(p.get("propertyReference")): p for p in items}
    return _PROPERTIES_CACHE[category_code]


def _tokens(*texts) -> set:
    joined = " ".join(str(t) for t in texts if t)
    return {tok.lower() for tok in re.split(r"[\s,;()\[\]]+", joined) if tok}


def pick_choice(choices: list, size: str = "", title: str = "") -> str:
    """Opción de una lista cerrada a partir de la talla (o, sin cifras sueltas, del título)."""
    if not choices:
        return ""
    lowered = {c.lower(): c for c in choices}
    size_tokens, title_tokens = _tokens(size), _tokens(title)
    # Opciones que aparezcan tal cual. Del título sólo las que no son un número suelto,
    # para no confundir medidas ("19 x 27 x 13 cm") con tallas.
    for low, original in sorted(lowered.items(), key=lambda kv: -len(kv[0])):
        if low in size_tokens or (len(low) >= 2 and not low.isdigit() and low in title_tokens):
            return original
    for neutral in NEUTRAL_CHOICES:
        if neutral in lowered:
            return lowered[neutral]
    for fallback in FALLBACK_SIZE_CHOICES:
        if fallback in lowered:
            return lowered[fallback]
    return choices[0]


def free_text_value(definition: dict, title: str, amz_data: dict) -> str:
    label = str(definition.get("label") or "").lower()
    for key, value in (amz_data or {}).items():
        if isinstance(value, str) and value.strip() and key.lower() in label:
            return value.strip()[:FREE_TEXT_MAX]
    return (title or "Voir description").strip()[:FREE_TEXT_MAX]


def auto_attribute(client, category_code: str, ref: str, title: str, amz_data: dict, color: str) -> dict | None:
    """{"propertyReference", "values"} para una propiedad sin regla fija, o None si no hay definición."""
    definition = category_properties(client, category_code).get(str(ref))
    if not definition:
        return None
    choices = definition.get("choices") or []
    if choices:
        value = pick_choice(choices, (amz_data or {}).get("size") or "", title)
    elif "couleur" in str(definition.get("label") or "").lower():
        value = color
    else:
        value = free_text_value(definition, title, amz_data)
    return {"propertyReference": str(ref), "values": [value]} if value else None

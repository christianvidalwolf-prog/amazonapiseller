#!/usr/bin/env python3
"""
Corrección de fichas de producto de Cdiscount con contenido en español → francés
--------------------------------------------------------------------------------
Auditoría: 15.462 fichas, ~888 con título/descripción en español (la causa raíz es
que `push_all_product_sheets.py` copia el título/descripción de Amazon FR, y para
los productos creados en España Amazon FR devuelve el contenido español del seller).

Este script:
  1. Carga `cdiscount_fichas_audit.json` (dump de GET /products) y detecta las fichas
     con contenido español (heurística + segunda pasada sobre descripciones).
  2. Traduce título y descripción ES→FR (Google Translate, con caché en disco),
     conservando marca+SKU en el título y la línea "Catégorie : …" de la descripción.
  3. Reenvía las fichas por POST /products-integration (mismo gtin +
     sellerProductReference → Modification) en lotes de ≤25 y verifica SIEMPRE el
     informe de integración (`GET /products-integration-reports`): sólo se marca
     corregida una ficha cuyo item sale como status=Integrated.

Regla de oro (skill cdiscount-product-creation): paquete aceptado ≠ ficha corregida.

Uso:
  python3 fix_cdiscount_spanish_fichas.py --dry-run          # traduce y muestra, no envía
  python3 fix_cdiscount_spanish_fichas.py --pilot            # 1 ficha de prueba + verificación
  python3 fix_cdiscount_spanish_fichas.py --limit 25         # corrige un lote y verifica
  python3 fix_cdiscount_spanish_fichas.py --only-skus A,B,C  # corrige SKUs concretos
  python3 fix_cdiscount_spanish_fichas.py --reconcile-only   # verifica paquetes pendientes
  python3 fix_cdiscount_spanish_fichas.py --report           # re-analiza el dump sin traducir
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import warnings
from datetime import datetime

import requests

warnings.filterwarnings("ignore")

from dotenv import load_dotenv  # noqa: E402

load_dotenv()
load_dotenv("backend/.env")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit_cdiscount_spanish import classify, es_score, fr_score  # noqa: E402

CLIENT_ID = os.getenv("CDISCOUNT_CLIENT_ID")
CLIENT_SECRET = os.getenv("CDISCOUNT_CLIENT_SECRET")
SELLER_ID = os.getenv("CDISCOUNT_SELLER_ID", "9891")
SALES_CHANNEL_ID = os.getenv("CDISCOUNT_SALES_CHANNEL_ID", "CDISFR")

TOKEN_URL = "https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token"
API_BASE = "https://api.octopia-io.net/seller/v2"
REPORT_URL = f"{API_BASE}/products-integration-reports"

DUMP_FILE = "data/cdiscount_fichas_audit.json"
PROGRESS_FILE = "data/cdiscount_fix_es_progress.json"
TRANSLATION_CACHE_FILE = "cdiscount_fix_translations.json"
CSV_OUT = "cdiscount_fichas_a_corregir.csv"

# Fichero opcional para forzar la categoría de un SKU al corregirlo:
#   { "45726SGI": "0C0I0I" }
# Se usa cuando la categoría asignada por Cdiscount contradice el contenido
# (p. ej. "FIGURINE MINIATURE" para una figura de 28 cm que el propio texto
# declara en "Sculptures > Statues") y el validador responde CategorizationError.
CATEGORY_OVERRIDES_FILE = "cdiscount_fix_category_overrides.json"

# Fichero opcional para fijar el título francés de un SKU al corregirlo:
#   { "37844SGI": "Patères murales maison x6 métal et céramique 15 cm" }
# El validador de Cdiscount exige que el título nombre el TIPO DE PRODUCTO de la
# categoría; cuando la traducción automática usa otra palabra (p. ej. "supports
# muraux" para unas patères), se fija el título a mano aquí.
TITLE_OVERRIDES_FILE = "cdiscount_fix_title_overrides.json"

_title_overrides: dict | None = None


def load_title_overrides() -> dict:
    global _title_overrides
    if _title_overrides is None:
        _title_overrides = {}
        if os.path.exists(TITLE_OVERRIDES_FILE):
            try:
                with open(TITLE_OVERRIDES_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    _title_overrides = {str(k): str(v) for k, v in data.items()}
            except Exception as err:
                log(f"⚠️ No se pudo leer {TITLE_OVERRIDES_FILE}: {err}")
    return _title_overrides

_category_overrides: dict | None = None


def load_category_overrides() -> dict:
    global _category_overrides
    if _category_overrides is None:
        _category_overrides = {}
        if os.path.exists(CATEGORY_OVERRIDES_FILE):
            try:
                with open(CATEGORY_OVERRIDES_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    _category_overrides = {str(k): str(v) for k, v in data.items()}
            except Exception as err:
                log(f"⚠️ No se pudo leer {CATEGORY_OVERRIDES_FILE}: {err}")
    return _category_overrides

TITLE_MAX = 132
DESCRIPTION_MAX = 1900
BATCH_MAX = 25
REPORT_POLL_SECONDS = 15
REPORT_WAIT_SECONDS = 300
MAX_RECONCILE_PACKAGES = 8
# Rechazos reintentables (cuota); el resto son errores de datos -> blocked
RETRYABLE_CODES = {"QuotaExceeded"}

CAT_LINE_RE = re.compile(r"\n*Catégorie\s*:.*$", re.DOTALL)


def log(msg: str):
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}", flush=True)


# --------------------------------------------------------------------- progreso

def normalize_progress(data: dict) -> dict:
    data.setdefault("fixed_skus", [])
    data.setdefault("refused_skus", {})
    data.setdefault("blocked_skus", {})
    data.setdefault("pending_packages", [])
    data.setdefault("total_fixed", 0)
    data.setdefault("last_run", None)
    return data


def load_progress() -> dict:
    if os.path.exists(PROGRESS_FILE):
        try:
            with open(PROGRESS_FILE, "r", encoding="utf-8") as f:
                return normalize_progress(json.load(f))
        except Exception as err:
            log(f"⚠️ No se pudo leer {PROGRESS_FILE} ({err}); se empieza de cero.")
    return normalize_progress({})


def save_progress(progress: dict):
    progress["fixed_skus"] = sorted(set(progress["fixed_skus"]))
    progress["total_fixed"] = len(progress["fixed_skus"])
    progress["last_run"] = datetime.now().isoformat()
    with open(PROGRESS_FILE, "w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2, ensure_ascii=False)


def load_translation_cache() -> dict:
    if os.path.exists(TRANSLATION_CACHE_FILE):
        try:
            with open(TRANSLATION_CACHE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def save_translation_cache(cache: dict):
    with open(TRANSLATION_CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=1)


# --------------------------------------------------------------------- API

def get_token() -> str:
    res = requests.post(
        TOKEN_URL,
        data={"grant_type": "client_credentials", "client_id": CLIENT_ID, "client_secret": CLIENT_SECRET},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=20,
    )
    res.raise_for_status()
    return res.json()["access_token"]


def get_headers(token: str) -> dict:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
        "SellerId": SELLER_ID,
        "SalesChannelId": SALES_CHANNEL_ID,
        "Accept-Language": "fr-FR",
    }


def fetch_report(client_headers: dict, package_id: str):
    try:
        res = requests.get(REPORT_URL, headers=client_headers,
                           params={"packageId": package_id}, timeout=30)
    except Exception as err:
        log(f"⚠️ No se pudo consultar el informe de {package_id}: {err}")
        return None
    if res.status_code != 200:
        log(f"⚠️ Informe de {package_id}: HTTP {res.status_code} {res.text[:120]}")
        return None
    return res.json().get("items", [])


# --------------------------------------------------------------------- traducción

_translate_cache: dict = {}


def translate_line(text: str, cache: dict) -> str:
    """Traduce una línea ES→FR con caché persistente. Devuelve el original si falla."""
    key = text.strip()
    if key in cache:
        return cache[key]
    q = urllib.parse.quote(key[:1500])
    url = (f"https://translate.googleapis.com/translate_a/single"
           f"?client=gtx&sl=es&tl=fr&dt=t&q={q}")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        translated = "".join(part[0] for part in data[0] if part and part[0])
        translated = translated.strip()
        if not translated:
            raise ValueError("traducción vacía")
        cache[key] = translated
        return translated
    except Exception as err:
        log(f"   ⚠️ Traducción falló ({err}): {key[:60]}…")
        return key


def translate_text(text: str, cache: dict) -> str:
    """Traduce un bloque línea a línea para conservar viñetas y estructura."""
    if not text or not text.strip():
        return text
    out = []
    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            out.append("")
        elif stripped.startswith("- ") and len(stripped) > 2:
            out.append(f"- {translate_line(stripped[2:], cache)}")
        elif re.match(r"^(Catégorie\s*:)", stripped):
            out.append(line)  # ya está en francés
        else:
            out.append(translate_line(stripped, cache))
    return "\n".join(out)


# --------------------------------------------------------------------- contenido

def strip_brand_sku_suffix(title: str, brand_name: str, sku: str):
    """Separa el sufijo 'MARCA SKU' del final del título; devuelve (texto, sufijo)."""
    t = (title or "").strip()
    suffix = f"{brand_name} {sku}".strip()
    if suffix and t.lower().endswith(suffix.lower()):
        return t[: len(t) - len(suffix)].rstrip(" -–—:|,"), suffix
    # El SKU puede ir delante de la marca o con separadores
    pattern = rf"\s*[-–—:|]\s*{re.escape(brand_name)}\s+{re.escape(sku)}\s*$"
    new_t = re.sub(pattern, "", t, flags=re.IGNORECASE)
    if new_t != t:
        return new_t.rstrip(" -–—:|,"), suffix
    pattern2 = rf"\s*[-–—:|]\s*{re.escape(sku)}\s*$"
    new_t2 = re.sub(pattern2, "", t, flags=re.IGNORECASE)
    if new_t2 != t:
        return new_t2.rstrip(" -–—:|,"), suffix
    return t, ""


def split_description(description: str):
    """Separa la descripción en (cuerpo, línea 'Catégorie : …' o '')."""
    d = (description or "").strip()
    match = re.search(r"\n(Catégorie\s*:.*$)", d, flags=re.DOTALL)
    if match:
        cat_line = match.group(1).strip()
        body = d[: match.start()].strip()
        return body, cat_line
    return d, ""


def build_french_fiche(item: dict, cache: dict) -> dict | None:
    """Construye el payload corregido (título FR + descripción FR) de una ficha."""
    sku = (item.get("sellers") or [{}])[0].get("productReference") or item.get("reference")
    brand_name = (item.get("brand") or {}).get("name") or ""
    gtin = item.get("gtin")
    category_code = load_category_overrides().get(sku) \
        or ((item.get("category") or {}).get("reference")) or None

    title_raw = item.get("label") or ""
    body, cat_line = split_description(item.get("description") or "")

    # La descripción suele arrancar con el eco del título: se elimina porque el
    # título se reconstruye al principio de la descripción final.
    if body:
        primer_parrafo = body.split("\n\n", 1)[0].strip()
        if primer_parrafo.lower() == title_raw.strip().lower():
            resto = body.split("\n\n", 1)
            body = resto[1].strip() if len(resto) > 1 else ""
    if not body:
        body = ""

    text_es, suffix = strip_brand_sku_suffix(title_raw, brand_name, sku)

    override = load_title_overrides().get(sku)
    if override:
        # Título fijado a mano (ya en francés, nombra el tipo de la categoría).
        title = override[:TITLE_MAX]
        if suffix and sku not in override:
            title = f"{title} {suffix}"[:TITLE_MAX]
    else:
        title_fr = translate_line(text_es, cache) if text_es else ""
        title = f"{title_fr} {suffix}".strip() if suffix else title_fr
    title = title[:TITLE_MAX]
    if len(title) > TITLE_MAX - 2:
        title = title[:TITLE_MAX].rsplit(" ", 1)[0]

    body_fr = translate_text(body, cache)
    parts = [title, body_fr]
    if cat_line:
        parts.append(cat_line)
    description = "\n\n".join(p for p in parts if p)
    if len(description) > DESCRIPTION_MAX:
        description = description[:DESCRIPTION_MAX].rsplit(" ", 1)[0]

    payload = {
        "gtin": gtin,
        "sellerProductReference": sku,
        "title": title,
        "description": description,
        "brand": brand_name or "Generic",
    }
    if category_code:
        payload["categoryCode"] = category_code
    return payload


# --------------------------------------------------------------------- informe

def settle_items(items, fixed: set, refused: dict, blocked: dict) -> dict:
    fixed_now, refused_now, blocked_now = [], [], []
    for it in items:
        sku = it.get("sellerProductReference")
        if not sku:
            continue
        if it.get("status") == "Integrated":
            fixed.add(sku)
            refused.pop(sku, None)
            blocked.pop(sku, None)
            fixed_now.append(sku)
            continue
        submitted = it  # para depurar
        errores = it.get("errors") or []
        codes = [e.get("code") for e in errores if e.get("code")]
        motivo = ", ".join(codes) or str(it.get("status") or "Refused")
        if any(code in RETRYABLE_CODES for code in codes):
            refused[sku] = motivo
            blocked.pop(sku, None)
            fixed.discard(sku)
            refused_now.append(sku)
        else:
            blocked[sku] = motivo
            refused.pop(sku, None)
            fixed.discard(sku)
            blocked_now.append(sku)
    return {"fixed": fixed_now, "refused": refused_now, "blocked": blocked_now}


def verify_package(client_headers: dict, package_id: str, skus: set, wait_seconds: int) -> list:
    deadline = time.time() + wait_seconds
    seen = {}
    while True:
        for it in fetch_report(client_headers, package_id) or []:
            sku = it.get("sellerProductReference")
            if sku in skus:
                seen[sku] = it
        if len(seen) >= len(skus) or time.time() >= deadline:
            return list(seen.values())
        time.sleep(REPORT_POLL_SECONDS)


def reconcile_packages(client_headers: dict, progress: dict, package_ids: list) -> dict:
    fixed = set(progress["fixed_skus"])
    refused = dict(progress["refused_skus"])
    blocked = dict(progress["blocked_skus"])
    pending = list(progress["pending_packages"])
    totals = {"fixed": 0, "refused": 0, "blocked": 0, "unseen": 0}
    for package_id in package_ids:
        entry = next((p for p in pending if p.get("packageId") == package_id), None)
        items = fetch_report(client_headers, package_id)
        if items is None:
            continue
        result = settle_items(items, fixed, refused, blocked)
        totals["fixed"] += len(result["fixed"])
        totals["refused"] += len(result["refused"])
        totals["blocked"] += len(result["blocked"])
        seen = {it.get("sellerProductReference") for it in items}
        expected = set(entry.get("skus", [])) if entry else set()
        unseen = sorted(expected - seen) if expected else []
        totals["unseen"] += len(unseen)
        log(f"  · {package_id[:8]}… informe={len(items)} | corregidas={len(result['fixed'])} "
            f"reintentables={len(result['refused'])} bloqueadas={len(result['blocked'])}"
            + (f" sin confirmar={len(unseen)}" if unseen else ""))
        pending = [p for p in pending if p.get("packageId") != package_id]
        if unseen:
            pending.append({"packageId": package_id, "skus": unseen,
                            "submittedAt": (entry or {}).get("submittedAt")})
    progress["fixed_skus"] = sorted(fixed)
    progress["refused_skus"] = refused
    progress["blocked_skus"] = blocked
    progress["pending_packages"] = pending
    return totals


# --------------------------------------------------------------------- clasificación

def select_fiches(items: list) -> list:
    """Fichas con contenido español: heurística general + segunda pasada de descripción.

    El título se puntúa SIN el sufijo "MARCA SKU": la marca "Vidal Regalos" es
    española y contaminaría la puntuación de fichas perfectamente francesas.
    """
    out = []
    for it in items:
        title = it.get("label") or ""
        desc = it.get("description") or ""
        brand_name = (it.get("brand") or {}).get("name") or ""
        sku = ((it.get("sellers") or [{}])[0].get("productReference")) or it.get("reference")
        title_body, _ = strip_brand_sku_suffix(title, brand_name, sku)
        body, _ = split_description(desc)
        # quitar el eco del título (contiene marca y SKU) antes de puntuar
        if body:
            primer = body.split("\n\n", 1)[0].strip()
            if primer.lower() == title.strip().lower():
                resto = body.split("\n\n", 1)
                body = resto[1].strip() if len(resto) > 1 else ""
        verdict = classify(title_body, body)
        if verdict in ("ES", "MIXTO"):
            out.append(("ES/MIXTO", it))
            continue
        # Segunda pasada: título FR pero descripción muy española
        d_es, d_fr = es_score(body), fr_score(body)
        if d_es >= 8 and d_es > d_fr:
            out.append(("DESC-ES", it))
    return out


# --------------------------------------------------------------------- main

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="traduce y muestra, no envía nada")
    parser.add_argument("--pilot", action="store_true", help="corrige 1 ficha y verifica el informe")
    parser.add_argument("--limit", type=int, default=None, help="número de fichas a corregir en esta ejecución")
    parser.add_argument("--only-skus", help="corrige sólo estos SKUs (separados por comas)")
    parser.add_argument("--reconcile-only", action="store_true", help="verifica paquetes pendientes; no envía")
    parser.add_argument("--verify-wait", type=int, default=REPORT_WAIT_SECONDS)
    parser.add_argument("--report", action="store_true", help="sólo re-analiza el dump")
    args = parser.parse_args()

    if not os.path.exists(DUMP_FILE):
        log(f"❌ No existe {DUMP_FILE}; ejecuta primero audit_cdiscount_spanish.py")
        return

    with open(DUMP_FILE, "r", encoding="utf-8") as f:
        items = json.load(f)
    fiches = select_fiches(items)
    log(f"📋 Fichas con contenido español detectadas: {len(fiches)} "
        f"(ES/MIXTO={sum(1 for v,_ in fiches if v=='ES/MIXTO')}, solo descripción={sum(1 for v,_ in fiches if v=='DESC-ES')})")

    if args.report:
        return

    global _translate_cache
    _translate_cache = load_translation_cache()
    progress = load_progress()

    # cola pendiente = fichas detectadas - ya corregidas - bloqueadas
    blocked = dict(progress["blocked_skus"])
    pendientes = [(v, it) for v, it in fiches
                  if (it.get("sellers") or [{}])[0].get("productReference") not in progress["fixed_skus"]
                  and (it.get("sellers") or [{}])[0].get("productReference") not in blocked]
    log(f"   pendientes de corregir: {len(pendientes)} (corregidas hasta ahora: {len(progress['fixed_skus'])}, "
        f"bloqueadas: {len(blocked)})")

    if args.only_skus:
        objetivo = [s.strip() for s in args.only_skus.split(",") if s.strip()]
        pendientes = [(v, it) for v, it in pendientes
                      if (it.get("sellers") or [{}])[0].get("productReference") in objetivo]
    if args.pilot:
        pendientes = pendientes[:1]
    elif args.limit:
        pendientes = pendientes[: args.limit]

    # CSV de revisión con el estado actual (antes de traducir)
    with open(CSV_OUT, "w", newline="", encoding="utf-8-sig") as f:
        import csv
        w = csv.writer(f, delimiter=";")
        w.writerow(["sku", "gtin", "motivo", "titulo_actual", "titulo_traducido"])
    # (se rellena abajo durante la construcción)

    if args.dry_run:
        cache = _translate_cache
        print("\n" + "=" * 100)
        for i, (v, it) in enumerate(pendientes[:8]):
            payload = build_french_fiche(it, cache)
            print(f"\n--- {i+1}. [{v}] {it['reference']} -> {payload['sellerProductReference']}")
            print(f"  TÍTULO ES : {(it.get('label') or '')[:120]}")
            print(f"  TÍTULO FR : {payload['title'][:120]}")
            print(f"  DESC FR (300): {payload['description'][:300]}…")
        save_translation_cache(cache)
        print(f"\n💾 Caché de traducción guardada ({len(cache)} líneas). No se ha enviado nada.")
        return

    if args.reconcile_only:
        ids = [p["packageId"] for p in progress["pending_packages"]][:MAX_RECONCILE_PACKAGES]
        if not ids:
            log("Nada que reconciliar.")
            return
        log(f"🔎 Reconciliando {len(ids)} paquete(s)…")
        totals = reconcile_packages(get_headers(get_token()), progress, ids)
        save_progress(progress)
        log(f"✅ Corregidas: {totals['fixed']} | reintentables: {totals['refused']} | "
            f"bloqueadas: {totals['blocked']} | sin confirmar: {totals['unseen']}")
        return

    if not pendientes:
        log("🎉 Nada pendiente de corregir.")
        return

    token = get_token()
    headers = get_headers(token)
    batch = pendientes[:BATCH_MAX]
    log(f"📤 Construyendo lote de {len(batch)} fichas (traducción ES→FR)…")

    payloads = []
    for v, it in batch:
        payload = build_french_fiche(it, _translate_cache)
        payloads.append(payload)
        time.sleep(0.25)  # cortesía con Google Translate
    save_translation_cache(_translate_cache)

    res = requests.post(f"{API_BASE}/products-integration", headers=headers,
                        json={"products": payloads}, timeout=30)
    if res.status_code not in (200, 202):
        log(f"❌ Error al subir el paquete ({res.status_code}): {res.text[:300]}")
        return
    package_id = res.json().get("packageId")
    log(f"📦 Paquete subido: {package_id} (verificando informe…)")

    fixed = set(progress["fixed_skus"])
    refused = dict(progress["refused_skus"])
    blocked_new = dict(progress["blocked_skus"])
    skus = {p["sellerProductReference"] for p in payloads}
    items_report = verify_package(headers, package_id, skus, args.verify_wait)
    result = settle_items(items_report, fixed, refused, blocked_new)

    vistos = {it.get("sellerProductReference") for it in items_report}
    unseen = sorted(skus - vistos)
    progress["fixed_skus"] = sorted(fixed)
    progress["refused_skus"] = refused
    progress["blocked_skus"] = blocked_new
    progress["pending_packages"] = [p for p in progress["pending_packages"]
                                    if p.get("packageId") != package_id]
    if unseen:
        progress["pending_packages"].append({
            "packageId": package_id, "skus": sorted(skus),
            "submittedAt": datetime.now().isoformat(),
        })
    save_progress(progress)

    log("-" * 70)
    log(f"✅ Corregidas confirmadas: {len(result['fixed'])}")
    log(f"🔁 Reintentables (cuota): {len(result['refused'])}")
    log(f"🛠️  Bloqueadas (error de dato): {len(result['blocked'])}")
    if result["blocked"]:
        for s in result["blocked"][:5]:
            log(f"    {s} [{blocked_new.get(s, '?')}]")
    if unseen:
        log(f"❓ Sin confirmar (pendientes de reconciliar): {len(unseen)}")
    log(f"📊 Progreso: {len(fixed)} corregidas / {len(fiches)} detectadas")


if __name__ == "__main__":
    main()

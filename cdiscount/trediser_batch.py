"""Alta de las fichas Trediser (MD/MDCAR) en Cdiscount/Octopia, por tandas y reanudable.

Fuente de datos (locale, ya generada):
  - /Users/christianvidalwolf/Stock/trediser_md_amazon.csv   (sku,price)
  - /Users/christianvidalwolf/AMAZON AWS SP-API/prestashop/data/products_amazon_es.json
  - /Users/christianvidalwolf/Stock/STOCK AMZ.csv            (stock y precio de venta)

Contenido: se traduce título/descripción ES->FR (fr-FR es obligatorio para Cdiscount) y se cachea
en data_fr.json. Estado en progress.jsonl; solo se marca "submitted" lo aceptado en un package,
y "integrated" cuando el informe lo confirma ítem a ítem.

Uso:
  python3 trediser_batch.py --dry-run --limit 3   # muestra el payload sin enviar
  python3 trediser_batch.py --limit 25            # envía una tanda (cuota ~25 fichas/hora)
  python3 trediser_batch.py --report <packageId>  # consulta el informe de una tanda
  python3 trediser_batch.py --pending             # qué queda por enviar
"""
import argparse
import csv
import html
import json
import os
import re
import sys
import time
import unicodedata
from pathlib import Path

import requests
from dotenv import load_dotenv

HOME = Path.home()
ENV_FILE = HOME / 'orca/amazonapiseller/cdiscount/.env'
STOCK = HOME / 'Stock'
HERE = Path(__file__).resolve().parent
DATA = HERE / 'data_trediser'
CATALOG = STOCK / 'trediser_md_amazon.csv'
LISTINGS = HOME / 'AMAZON AWS SP-API/prestashop/data/products_amazon_es.json'
STOCK_CSV = STOCK / 'STOCK AMZ.csv'

TOKEN_URL = 'https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token'
BASE = 'https://api.octopia-io.net/seller/v2'
BATCH = 25  # el informe devuelve como máximo 25 ítems por package
MAX_TITLE = 132
MAX_DESC = 1500

DATA.mkdir(exist_ok=True)
TRANSLATIONS = DATA / 'translations_fr.json'
PROGRESS = DATA / 'progress.jsonl'
PACKAGES = DATA / 'packages.jsonl'


def env():
    load_dotenv(ENV_FILE)
    token = requests.post(TOKEN_URL, data={
        'grant_type': 'client_credentials',
        'client_id': os.environ['CDISCOUNT_CLIENT_ID'],
        'client_secret': os.environ['CDISCOUNT_CLIENT_SECRET'],
    }, headers={'Content-Type': 'application/x-www-form-urlencoded'}, timeout=30)
    token.raise_for_status()
    return {
        'Authorization': f"Bearer {token.json()['access_token']}",
        'SellerId': os.environ['CDISCOUNT_SELLER_ID'],
        'Accept-Language': 'fr-FR',
    }


def stock_and_price():
    lines = STOCK_CSV.read_text(encoding='utf-8-sig').splitlines()
    attrs = lines[4].split('\t')
    iq = attrs.index('fulfillment_availability#1.quantity')
    ip = next(i for i, a in enumerate(attrs)
              if 'A1RKKUPIHCS9HS' in a and 'our_price' in a and a.endswith('value_with_tax'))
    num = lambda v: float(v.replace(',', '.')) if v.strip() else 0.0  # noqa: E731
    out = {}
    for line in lines[6:]:
        c = line.split('\t')
        if c[0].strip():
            out[c[0].strip()] = (int(num(c[iq])), num(c[ip]))
    return out


TREDISER_XLS = STOCK / 'STOCK TREDISER.xls'
MINI_CATEGORY = '01090A'  # VEHICULE MINIATURE ASSEMBLE
_MINI_RE = re.compile(r'[ée]chelle 1:\d+', re.I)


def trediser_names():
    """código -> nombre del proveedor (para saber qué producto es realmente)."""
    try:
        import pandas as pd
        df = pd.read_excel(TREDISER_XLS, header=None)
    except Exception:
        return {}
    out = {}
    for _, row in df.iterrows():
        code = str(row[0]).replace('.0', '').strip()
        if code.isdigit() and len(code) >= 4 and isinstance(row[1], str):
            out[code] = row[1].strip()
    return out


def fix_content(ref, title, description, names):
    """Ajusta título/descripción cuando Cdiscount no puede validar la categoría.

    - Miniaturas a escala: se declaran como figurine décorative (no es un vehículo real).
    - Pureras/estuches de mechero: se declaran como étui pour briquet y no como "funda".
    """
    code = ref[:-5] if ref.endswith('MDCAR') else ref[:-2]
    name = names.get(code, '').upper()
    if 'PURERA' in name or re.search(r'\b(etui|étui) en cuir\b', title, re.I):
        if 'briquet' not in title.lower():
            title = 'Étui en cuir pour briquet ' + title
        if 'briquet' not in description.lower()[:200]:
            description = 'Étui (pochette) en cuir pour briquet. ' + description
    elif _MINI_RE.search(title):
        # Vehículo a escala que no rueda: categoría 01090A (vehículo miniatura ensamblado)
        title = re.sub(r'^(figurine d[ée]corative|figurine|miniature)\s+', '', title, flags=re.I)
        title = 'Véhicule miniature assemblé ' + title
        description = ('Véhicule miniature assemblé de collection (non motorisé, non roulant, '
                       'sans circuit), destiné à la décoration intérieure. ') + description
        return title, description, MINI_CATEGORY
    return title, description, None


def clean(text):
    text = re.sub(r'<[^>]+>', ' ', text or '')
    text = html.unescape(text)
    return re.sub(r'\s+', ' ', text).strip()


def shorten(text, limit):
    if len(text) <= limit:
        return text
    cut = text[:limit]
    return cut[:cut.rfind(' ')].rstrip(' ,.;-')


GOOGLE_TRANSLATE = 'https://clients5.google.com/translate_a/t'


def _google_batch(batch):
    """Traduce una lista de textos ES->FR con el endpoint de la extensión de Chrome."""
    r = requests.get(GOOGLE_TRANSLATE,
                     params=[('client', 'dict-chrome-ex'), ('sl', 'es'), ('tl', 'fr')]
                     + [('q', t) for t in batch], timeout=90)
    r.raise_for_status()
    data = r.json()
    if isinstance(data, str):
        data = [data]
    if len(data) != len(batch):
        raise ValueError(f'respuesta inesperada: {len(data)} de {len(batch)}')
    return [d if isinstance(d, str) else ''.join(x.get('trans', '') for x in d) for d in data]


def translate(texts):
    """Traduce ES->FR con caché en disco, agrupando textos en peticiones cortas."""
    cache = json.loads(TRANSLATIONS.read_text()) if TRANSLATIONS.exists() else {}
    todo = sorted({t for t in texts if t and not cache.get(t)})
    if not todo:
        return cache
    batches, current, size = [], [], 0
    for text in todo:
        if current and size + len(text) > 1200:
            batches.append(current)
            current, size = [], 0
        current.append(text)
        size += len(text)
    if current:
        batches.append(current)

    failed = []
    for n, batch in enumerate(batches, 1):
        for attempt in range(6):
            try:
                for text, out in zip(batch, _google_batch(batch)):
                    if not out:
                        raise ValueError('traducción vacía')
                    cache[text] = out
                break
            except Exception as exc:
                if attempt == 5:
                    failed += [(t[:60], str(exc)[:120]) for t in batch]
                else:
                    time.sleep(2 ** attempt)
        time.sleep(0.4)
        if n % 10 == 0:
            TRANSLATIONS.write_text(json.dumps(cache, ensure_ascii=False))
            print(f'  traducidos {n}/{len(batches)} bloques', flush=True)
    TRANSLATIONS.write_text(json.dumps(cache, ensure_ascii=False))
    if failed:
        raise RuntimeError(f'{len(failed)} textos sin traducir (no se envía nada en español): {failed[:3]}')
    return cache


def build(limit_skus=None):
    prices = {r['sku'].strip(): float(r['price']) for r in csv.DictReader(open(CATALOG))}
    listings = {p['reference']: p for p in json.loads(LISTINGS.read_text())}
    stock = stock_and_price()
    refs = [r for r in prices if limit_skus is None or r in limit_skus]
    names = trediser_names()

    texts = []
    for ref in refs:
        p = listings[ref]
        texts.append(p['name'])
        texts.append(clean(' '.join([p['description']] + p['bullets']))[:MAX_DESC * 2])
    tr = translate(texts)

    items = []
    for ref in refs:
        p = listings[ref]
        desc_es = clean(' '.join([p['description']] + p['bullets']))
        title_fr = tr.get(p['name'], '') or p['name']
        desc_fr = tr.get(desc_es[:MAX_DESC * 2], '') or desc_es
        title_fr, desc_fr, category_fr = fix_content(ref, title_fr, desc_fr, names)
        title_fr = shorten(title_fr, MAX_TITLE)
        desc_fr = shorten(desc_fr, MAX_DESC)
        qty, amz_price = stock.get(ref, (0, 0.0))
        item = {
            'gtin': int(p['ean13']),
            'sellerProductReference': ref,
            'title': title_fr,
            'description': desc_fr,
            'brand': 'Rocking Gifts',
            'sellerPictureUrls': [{'index': i, 'url': u} for i, u in enumerate(p['images'][:5], 1)],
            '_price': amz_price or prices[ref],
            '_qty': qty,
        }
        if category_fr:
            item['categoryCode'] = category_fr
        items.append(item)
    return items


def pending_refs():
    """Referencias ya enviadas en algún package de fichas (aunque aún no se hayan verificado)."""
    refs = set()
    if PACKAGES.exists():
        for line in PACKAGES.read_text().splitlines():
            refs.update(json.loads(line).get('references') or [])
    return refs


def submit(items, dry=False):
    payload = {'products': [{k: v for k, v in i.items() if not k.startswith('_')} for i in items]}
    if dry:
        print(json.dumps(payload, ensure_ascii=False, indent=1)[:4000])
        return None
    h = env()
    r = requests.post(f'{BASE}/products-integration', headers={**h, 'Content-Type': 'application/json'},
                      json=payload, timeout=120)
    print('POST /products-integration ->', r.status_code, r.text[:300])
    if r.status_code not in (200, 202):
        return None
    package_id = r.json().get('packageId') or r.json().get('package', {}).get('packageId')
    with PACKAGES.open('a') as f:
        f.write(json.dumps({'packageId': package_id, 'ts': time.strftime('%Y-%m-%d %H:%M:%S'),
                            'references': [i['sellerProductReference'] for i in items],
                            'status': 'accepted'}) + '\n')
    return package_id


def report(package_id):
    h = env()
    r = requests.get(f'{BASE}/products-integration-reports', headers=h,
                     params={'packageId': package_id}, timeout=120)
    print('GET report ->', r.status_code)
    body = r.json()
    items = body.get('items') or body.get('productIntegrationReports') or []
    print(f'{len(items)} ítems')
    with PROGRESS.open('a') as f:
        for it in items:
            ref = it.get('sellerProductReference') or it.get('reference')
            status = it.get('status') or it.get('integrationStatus')
            errors = it.get('errors') or it.get('errorMessages') or ''
            print(f"  {ref}: {status} {json.dumps(errors, ensure_ascii=False)[:200]}")
            f.write(json.dumps({'reference': ref, 'packageId': package_id, 'fiche_status': status,
                                'errors': errors, 'ts': time.strftime('%Y-%m-%d %H:%M:%S')},
                               ensure_ascii=False) + '\n')
    return items


# --- Ofertas (precio + stock) ---
# Cdiscount FR exige VAT + EcoTax + DeaTax en cada oferta (0 si no aplica)
PRICE_TAXES = [{'code': 'VAT', 'value': 20}, {'code': 'DeaTax', 'value': 0.0},
               {'code': 'EcoTax', 'value': 0.0}]
DELIVERY = [{'code': 'THD', 'cost': 4.95, 'additionalCost': 0.0}]
PREPARATION_TIME = 3
SALES_CHANNEL = 'CDISFR'


def latest_fiche_status():
    """referencia -> último estado conocido de su ficha."""
    out = {}
    if PROGRESS.exists():
        for line in PROGRESS.read_text().splitlines():
            d = json.loads(line)
            if d.get('fiche_status'):
                out[d['reference']] = d['fiche_status']
    return out


def retry_refused():
    """Reenvía las fichas rechazadas (con el contenido corregido)."""
    status = latest_fiche_status()
    refs = [r for r, s in status.items() if s in ('Refused', 'Rejected')]
    if not refs:
        print('no hay fichas rechazadas')
        return
    print(f'reintento de {len(refs)} fichas rechazadas: {refs}', flush=True)
    package = submit(build(set(refs)))
    if package:
        wait_report(package, len(refs))


def integrated_refs():
    ok = set()
    if PROGRESS.exists():
        for line in PROGRESS.read_text().splitlines():
            d = json.loads(line)
            if d.get('fiche_status') == 'Integrated':
                ok.add(d['reference'])
    return ok


def offered_refs():
    if not (DATA / 'offers.jsonl').exists():
        return set()
    return {json.loads(l)['reference'] for l in (DATA / 'offers.jsonl').read_text().splitlines()
            if json.loads(l).get('offer_status') == 'Integrated'}


def offer_exists(h, ref):
    r = requests.get(f'{BASE}/offers', headers=h,
                     params={'salesChannelId': SALES_CHANNEL, 'sellerExternalReferences': ref}, timeout=60)
    return bool(r.json().get('items'))


def build_offers(refs, kinds):
    stock = stock_and_price()
    listings = {p['reference']: p for p in json.loads(LISTINGS.read_text())}
    offers = []
    for ref in refs:
        qty, price = stock.get(ref, (0, 0.0))
        offer = {
            'sellerExternalReference': ref,
            'condition': 'New',
            'price': {'price': round(price, 2), 'taxes': PRICE_TAXES},
            'deliveryModes': DELIVERY,
            'preparationTime': PREPARATION_TIME,
            'quantity': max(qty, 0),
        }
        if kinds[ref] == 'create':
            # solo al crear: el GTIN identifica el producto. Al actualizar no se envía.
            offer['product'] = {'gtin': str(listings[ref]['ean13']),
                                'reference': listings[ref]['asin'] or ref}
        offers.append(offer)
    return offers


def submit_offers(refs, dry=False):
    h = env()
    kinds = {ref: ('update' if offer_exists(h, ref) else 'create') for ref in refs}
    creates = [r for r in refs if kinds[r] == 'create']
    updates = [r for r in refs if kinds[r] == 'update']
    print(f'  ofertas nuevas: {len(creates)} | ya existentes (solo precio/stock): {len(updates)}', flush=True)
    if dry:
        print(json.dumps(build_offers(refs, kinds)[:2], ensure_ascii=False, indent=1))
        return None
    return _submit_offer_packages(creates, updates, kinds, h)


def _submit_offer_packages(creates, updates, kinds, h):
    h = {**h, 'Content-Type': 'application/json', 'SalesChannelId': SALES_CHANNEL}
    packages = []
    for package_type, refs in (('Upsert', creates), ('Update', updates)):
        if not refs:
            continue
        offers = build_offers(refs, kinds)
        r = requests.post(f'{BASE}/offer-packages', headers=h,
                          json={'packageType': package_type}, timeout=60)
    print('POST /offer-packages ->', r.status_code)
    r.raise_for_status()
    location = r.headers.get('Content-Location', '')
    package_id = location.rstrip('/').split('/')[-1]
    if not package_id:
        raise RuntimeError(f'sin Content-Location: {dict(r.headers)}')
    for start in range(0, len(offers), 100):
        part = offers[start:start + 100]
        rr = requests.post(f'{BASE}/offer-packages/{package_id}/offer-requests', headers=h,
                           json=part, timeout=120)
        print(f'  {package_type} {start + len(part)}/{len(offers)} -> {rr.status_code} {rr.text[:150]}')
        rr.raise_for_status()
    pr = requests.patch(f'{BASE}/offer-packages/{package_id}', headers=h, json={'state': 'Ready'}, timeout=60)
    print('PATCH state Ready ->', pr.status_code)
    pr.raise_for_status()
    print('offer package', package_type, ':', package_id)
    packages.append(package_id)
    return packages


def offer_results(package_id, wait=60):
    h = {**env(), 'SalesChannelId': SALES_CHANNEL}
    time.sleep(wait)
    r = requests.get(f'{BASE}/offer-packages/{package_id}/offer-requests-results', headers=h,
                     params={'limit': 100}, timeout=120)
    print('GET offer results ->', r.status_code)
    body = r.json()
    items = body.get('items', [])
    print(f'{len(items)} resultados')
    with (DATA / 'offers.jsonl').open('a') as f:
        for it in items:
            ref = it.get('sellerExternalReference')
            status = it.get('integrationStatus')
            results = it.get('results')
            print(f"  {ref}: {status} {json.dumps(results, ensure_ascii=False)[:180]}")
            f.write(json.dumps({'reference': ref, 'packageId': package_id, 'offer_status': status,
                                'results': results, 'ts': time.strftime('%Y-%m-%d %H:%M:%S')},
                               ensure_ascii=False) + '\n')
    return items


TERMINAL = {'Integrated', 'Refused', 'Rejected', 'Error'}


def wait_report(package_id, expected, timeout=1800, step=60):
    deadline = time.time() + timeout
    while time.time() < deadline:
        items = report(package_id)
        statuses = {(i.get('status') or i.get('integrationStatus')) for i in items}
        if len(items) >= expected and statuses <= TERMINAL:
            return items
        print(f'  ...{len(items)} ítems, estados {statuses}, reintento en {step}s', flush=True)
        time.sleep(step)
    raise TimeoutError(f'informe incompleto para {package_id}')


def wait_offers(package_id, expected, timeout=1200, step=60):
    deadline = time.time() + timeout
    while time.time() < deadline:
        items = offer_results(package_id, wait=0)
        statuses = {i.get('integrationStatus') for i in items}
        if len(items) >= expected and statuses <= TERMINAL:
            return items
        print(f'  ...{len(items)} ofertas, estados {statuses}, reintento en {step}s', flush=True)
        time.sleep(step)
    raise TimeoutError(f'resultados incompletos para {package_id}')


def run_cycle(limit=BATCH):
    """Una tanda completa: reintentos -> fichas pendientes -> verificación -> ofertas -> verificación."""
    allrefs = [r['sku'].strip() for r in csv.DictReader(open(CATALOG))]
    status = latest_fiche_status()
    refused = [r for r, s in status.items() if s in ('Refused', 'Rejected')]
    print(f'=== ciclo {time.strftime("%Y-%m-%d %H:%M:%S")} | rechazadas {len(refused)} | '
          f'integradas {len(integrated_refs())} | ofertas {len(offered_refs())} ===', flush=True)
    if refused:
        print(f'-- reintento fichas rechazadas: {len(refused)}', flush=True)
        package = submit(build(set(refused)))
        if package:
            wait_report(package, len(refused))
    pending = [r for r in allrefs if r not in pending_refs()]
    if pending:
        batch = pending[:limit]
        print(f'-- fichas nuevas: {len(batch)} de {len(pending)} pendientes', flush=True)
        package = submit(build(set(batch)))
        if package:
            wait_report(package, len(batch))
    refs = sorted(integrated_refs() - offered_refs())
    if refs:
        print(f'-- ofertas: {len(refs)}', flush=True)
        expected_offers = len(refs)
        packages = submit_offers(refs) or []
        for package in packages:
            wait_offers(package, expected_offers)
    print(f'=== fin ciclo: fichas integradas {len(integrated_refs())} | ofertas {len(offered_refs())} ===', flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--limit', type=int, default=BATCH)
    ap.add_argument('--report')
    ap.add_argument('--offers', action='store_true', help='crea ofertas para las fichas ya integradas')
    ap.add_argument('--offer-results', help='consulta el resultado de un offer package')
    ap.add_argument('--pending', action='store_true')
    ap.add_argument('--run', action='store_true', help='ciclo completo: fichas + informe + ofertas + resultados')
    ap.add_argument('--retry-refused', action='store_true', help='reenvía fichas rechazadas con el contenido corregido')
    args = ap.parse_args()

    if args.offer_results:
        offer_results(args.offer_results)
        return
    if args.offers:
        refs = sorted(integrated_refs() - offered_refs())
        refs = refs[:args.limit]
        print(f'ofertas a crear: {len(refs)}')
        if not refs:
            return
        package = submit_offers(refs, dry=args.dry_run)
        if package:
            print('consulta con: --offer-results', package)
        return
    if args.report:
        report(args.report)
        return
    done = pending_refs()
    allrefs = [r['sku'].strip() for r in csv.DictReader(open(CATALOG))]
    todo = [r for r in allrefs if r not in done]
    if args.run:
        run_cycle(args.limit)
        return
    if args.retry_refused:
        retry_refused()
        return
    if args.pending:
        print(f'pendientes: {len(todo)} | enviados: {len(done)}')
        print(' '.join(todo[:30]))
        return
    batch = todo[:args.limit]
    print(f'lote: {len(batch)} de {len(todo)} pendientes')
    items = build(set(batch))
    package_id = submit(items, dry=args.dry_run)
    if package_id:
        print('packageId:', package_id)
        print('consulta el informe con: --report', package_id)


if __name__ == '__main__':
    main()

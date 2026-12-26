#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
analiza_precios.py — Auditoría de precios y márgenes del proveedor "Minerales" (Vives Cortada).

TAREA: ¿está el catálogo de Minerales mal de precio y de margen?
Reproducible, SOLO LECTURA, sin red, sin escrituras en Amazon. No cambia ningún precio.

FUENTES (rutas absolutas por defecto; override con argumentos):
  --feed        /Users/christianvidalwolf/Stock/minerales_stock_20261127.csv
                feed diario proveedor Vives Cortada; ';'; BOM; 9.000 referencias;
                Nombre;Referencia;Categoría;Descripción corta;Precio (imp. excl.);Cantidad;URL Imagen
                'Precio (imp. excl.)' = coste proveedor SIN IVA (0,00 / vacío = coste no informado);
                'Cantidad' = stock proveedor (0 = agotado). Referencias duplicadas/vacías:
                deduplicar por Referencia quedándose con la de coste > 0.
  --es          <repo>/catalogo_completo.csv     catálogo ES; ';'; BOM; seller-sku,price,quantity,status,fulfillment-channel,asin1,item-name
  --de          <repo>/de_all_listing_report.tsv catálogo DE; TSV; seller-sku,price,quantity,status,fulfillment-channel
  --fixed       <repo>/fixed_prices.csv          precios fijos manuales; 'sku;pais;precio'; MANDAN sobre todo (pais ES/DE/FR/IT/...)
  --ventas      <repo>/ventas_2026.csv           pedidos; ';'; BOM; sku,quantity,order-status,sales-channel...
                unidades_2026 = suma de quantity excluyendo order-status='Cancelled' (incluye Pending/Shipped/Shipping; todos los canales)
  --fba-inv     <repo>/inventario_fba.csv        inventario FBA; ';'; BOM; SKU,Disponible,Total,...
  --competencia <repo>/otros_vendedores_ES_2026-11-05.csv  scan parcial de competencia ES (26 filas); ANECDÓTICO, no estadístico

SKU PROVEEDOR: los SKU de Amazon del proveedor llevan sufijo VC/VCI/VCT/VCFBA/VCIFBA/RGVC/RGVCFBA
  regex: (RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$   (sufijos ordenados de más largo a más corto)
  El PREFIJO NUMÉRICO del SKU es la Referencia del proveedor (ej. '10006VC' -> ref '10006').
  Se prueba primero el prefijo completo y luego sus dígitos iniciales para casar 'Referencia' del feed.
  FBA (repo: backend/src/modules/advertising/adContext.sync.ts isFbaSku + scripts/lib/fba-replication.ts):
  fulfillment-channel=='AMAZON_EU' O sku.upper().endswith('FBA').

IVA (margen sobre PVP sin IVA): ES 21 % ; DE 19 %.   PVP sin IVA = PVP efectivo / (1+IVA).
COSTE = 'Precio (imp. excl.)' sin IVA del feed proveedor (0/vacío = no se puede valorar).

MARGEN BRUTO SIMPLE (requerido):
  margen_bruto = PVP sin IVA − coste ;  margen_pct = margen_bruto / PVP sin IVA.
  (margen_pct_* vacío si coste==0 o no se puede valorar, o PVP no válido.)

PRECIO EFECTIVO: pvp = fixed_prices[sku,pais] si existe, si no precio del catálogo. fixed_prices.csv MANDA.
  pvp_fijo_es = precio fijo ES (o vacío).  contradicción = catálogo>0 AND fijo>0 AND |catálogo−fijo|>0,01.

COMISIÓN DE AMAZON — ESTIMADOR EXISTENTE EN EL REPO (citado; ver informe):
  · backend/src/spapi/endpoints/productFees.ts:
      getMyFeesEstimateForSKU(client,{marketplaceId,sku,price,currency,shipping,isAmazonFulfilled})
        -> POST /products/fees/v0/listings/{SellerSKU}/feesEstimate (Product Fees API; FBA si isAmazonFulfilled=true)
      extractFeeBreakdown(result) -> {totalFees, referralFee, fulfillmentFee, closingFee, perItemFee, currency, details}
  · backend/src/modules/pricing/pricing.service.ts:
      PricingService.getUnitMargin(...) usa productFees + getSellerboardCost;
      margin = price − fees.total − landedCost ; landedCost = unitCost + domesticShippingCost ;
      PricingService.getMarginsSnapshot(...) publica snapshot 'margins:products' (FBA ES) con el mismo modelo;
      feesEstimateWithRetry (FEES_ATTEMPTS=3) reintenta 'ServerError'.
  · backend/src/lib/sellerboardCosts.ts getSellerboardCost(sku): coste SKU desde snapshots Supabase
      'costs:products:*' importados de Sellerboard (unitCost, vatRate, domesticShippingCost, restOfWorldShippingCost...)
  · backend/scripts/build-costs-index.ts ('build:costs-index'): construye 'costs:products:index' SKU->chunk desde
      'costs:products:NNNN' + 'costs:products:meta'. (Aquí NO se usa: el coste de esta auditoría es el feed proveedor.)
  · backend/src/modules/advertising/... módulo de costes de advertising (ACoS/ads): NO aplica al margen bruto de unidad
      solicitado; se cita pero no se resta. ads-*.ts son costes publicitarios, aparte de comisión+FBA.
  Este script es OFFLINE y reproducible sobre los CSV dados (sin llamar a Amazon), por lo que usa el
  FALLBACK EXPLÍCITO de la tarea: **COMISIÓN DE REFERIDOS = 15 % de PVP sin IVA** (comisión_de_referidos=0.15).
  Amazon real (vía el estimador del repo / Product Fees API) puede diferir: comisión real por categoría y
  tarifas FBA/closing NO están en los CSV. Como cruce, si existe junto a este script el volcado READ-ONLY
  'margins_products.json' (snapshot 'margins:products' producido por PricingService.getMarginsSnapshot,
  Product Fees API + coste Sellerboard; FBA ES; NO usa coste proveedor), se añaden columnas xcheck_* y
  una sección de validación. NO se restan FBA/closing en el modelo principal (no hay datos offline).
  margen tras comisión (modelo 15 % referidos):
    comision = 0.15 × PVP sin IVA ;  margen_post_comision = PVP sin IVA − coste − comision ;
    margen_pct_post_comision = margen_post_comision / PVP sin IVA = margen_pct − 0,15.

SUPUESTOS (todos explícitos; ver 'Supuestos' en resumen.md):
  · Redondeo a céntimos en todas las salidas. Cálculos internos sin redondear intermedio.
  · comisión referidos 15 % sobre PVP sin IVA (fallback documentado de la tarea). No se modelan FBA/closing/storage/ads/devoluciones.
  · IVA no es coste: se separa; margen sobre PVP sin IVA. coste siempre sin IVA.
  · unidades_2026 no se restan devoluciones (no filtramos por item-status; sí excluimos Cancelled).
  · 'agotado en Amazon' ES: status!='Active' OR stock_amazon_es==0. stock FBA=Disponible(inventario_fba) si FBA, si no quantity catálogo.
  · Regla de país (runbook docs/runbooks/listings-inactivos.md + CLAUDE.md, decisión 2026-10-21):
      FBA: DE = ES ; FR = IT = ES + 2 ; FBM: DE +5, FR +6, IT +7 sobre ES ; fixed_prices.csv manda.
      'Desviaciones de la regla de país (ES vs DE)': sobre precios EFECTIVOS; DE=ES(FBA)/DE+5(FBM); tolerancia 0,01 €.
      (FR/IT no se pueden verificar offline: no hay catálogo FR/IT; sólo se contrastan contra fixed_prices si existen.)
  · 'precio claramente erróneo': PVP no numérico O vacío O ==0 O >= 9.999 (sentinel '9.999' de la tarea) ;
      además anom_ratio_extremo = coste>0 AND PVP>0 AND PVP/coste > 20 (revisar join/error; no implica precio erróneo).
  · 'margen insuficiente' = margen_pct < 0,20 (20 % sobre PVP sin IVA) ; 'negativo' = margen_bruto <= 0.
      pvp<=coste (pérdida directa) => margen_pct<=0. La cifra final se calcula sobre SKU con margen computable
      (coste>0 AND PVP>0) y también sobre TODO el universo (denominadores explícitos).
  · Universo: SKU Minerales (regex) en ES ∪ DE ∪ inventario FBA ∪ fixed_prices. Filas por SKU; sin listing ES => estado_es='SIN_LISTING'.
      'amzn.gr.*' no casa el regex (Grade&Resell de Amazon; runbook) -> excluido.
  · otros_vendedores (26 filas, scan parcial): anécdota, no conclusión estadística. 'comparable' = Tengo oferta=Sí AND
      Terceros(sin Amazon) numérico >0 AND Mi precio numérico>0 AND Precio más bajo tercero numérico>0.
      'por encima del mercado' = Mi precio > Precio más bajo tercero. Se informa global y sólo-Minerales.
"""
import argparse, csv, json, os, re, sys, statistics
from collections import defaultdict

SUF = re.compile(r"(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$")
LEAD_DIGITS = re.compile(r"^(\d+)")
VAT_ES = 0.21
VAT_DE = 0.19
REFERRAL = 0.15
MARGEN_MIN = 0.20
ABSURD_PRICE = 9999.0  # '9.999' sentinel; también se marca precio>=este valor
RATIO_EXTREMO = 20.0
TOL = 0.01
CENT = lambda x: (round(x + 0.0, 2))

def parse_num(s):
    if s is None: return None
    s = str(s).strip()
    if s == "": return None
    s = s.replace("\xa0", "").replace(" ", "").replace(",", ".")
    # separadores de miles tipo 1.234,56 -> ya normalizado a 1.234.56; intentar limpiar miles
    if s.count(".") > 1:
        s = s.replace(".", "", s.count(".") - 1)
    try:
        return float(s)
    except ValueError:
        return None

def parse_int(s):
    v = parse_num(s)
    return int(round(v)) if v is not None else 0

def is_minerales(sku):
    return bool(SUF.search(sku.strip()))

def split_ref(sku):
    """-> (sufijo, prefijo_completo, prefijo_digitos|None)"""
    s = sku.strip()
    m = SUF.search(s)
    if not m: return (None, None, None)
    suf = m.group(1)
    prefix = s[:m.start()].strip()
    dm = LEAD_DIGITS.match(prefix)
    digits = dm.group(1) if dm else None
    return (suf, prefix, digits)

def ref_of(sku):
    _, prefix, digits = split_ref(sku)
    return prefix

def _norm_tokens(name):
    import unicodedata
    s = (name or "").lower()
    s = "".join(ch for ch in unicodedata.normalize("NFKD", s) if not unicodedata.combining(ch))
    toks = re.findall(r"[a-z0-9]+", s)
    stop = {"rocking","gifts","vidal","regalos","mineral","minerales","cristal","cristales","para","con","los","las",
            "the","and","una","uno","del","por","sin","kits","kit","set","pack","juego","natural","naturales",
            "belleza","energetica","energia","meditacion","meditar","amuletos","espiritual","espirituales","sanacion",
            "terapia","terapias","holistica","reiki","chakra","chakras","spiritual","decoracion","regalo","botana",
            "personalizado","grande","pequeno","pequena","nuevo","nueva","estilo","diseno","color","colores"}
    return {t for t in toks if len(t) >= 4 and t not in stop}

def name_overlap(a, b):
    """solape de tokens significativos entre dos nombres, 0..1. 0 = sin coincidencia."""
    A = _norm_tokens(a); B = _norm_tokens(b)
    if not A or not B: return None
    inter = len(A & B)
    return inter / float(min(len(A), len(B)))

def read_csv(path, delim, encoding="utf-8-sig"):
    with open(path, encoding=encoding, newline="") as f:
        return list(csv.DictReader(f, delimiter=delim))

def first_key(row, *names):
    for n in names:
        if n in row: return row[n]
    return None

def load_feed(path):
    """Coste proveedor por Referencia. Dedup: quedarse con la de coste > 0."""
    feed = {}          # ref -> dict
    n_rows = n_empty_ref = n_dup_ref = 0
    raw_costs = defaultdict(list)
    for row in read_csv(path, ";"):
        n_rows += 1
        ref = (first_key(row, "Referencia", "referencia", "REFERENCIA") or "").strip()
        if ref == "":
            n_empty_ref += 1
            continue
        cost = parse_num(first_key(row, "Precio (imp. excl.)", "precio (imp. excl.)"))
        cost = cost if (cost is not None and cost > 0) else 0.0
        qty = parse_int(first_key(row, "Cantidad", "cantidad"))
        rec = {
            "ref": ref,
            "nombre": (first_key(row, "Nombre", "nombre") or "").strip(),
            "categoria": (first_key(row, "Categoría", "Categoria", "categoria") or "").strip(),
            "coste": cost,
            "stock_proveedor": qty,
            "url": (first_key(row, "URL Imagen", "url imagen") or "").strip(),
        }
        raw_costs[ref].append(cost)
        if ref in feed: n_dup_ref += 1
        if ref not in feed or (feed[ref]["coste"] <= 0 and cost > 0):
            feed[ref] = rec
        else:
            # conservar stock del duplicado si el guardado no tiene? mantener simple: no sobrescribir coste>0
            pass
    return feed, {"n_rows": n_rows, "n_empty_ref": n_empty_ref, "n_dup_ref": n_dup_ref,
                  "n_refs": len(feed)}

def find_cost(feed, sku):
    """-> (coste|None, ref_in_feed:bool, ref_match:str|None, stock_prov|None, nombre_prov, categoria_prov)"""
    suf, prefix, digits = split_ref(sku)
    for key in (prefix, digits):
        if key and key in feed:
            r = feed[key]
            return (r["coste"], True, key, r["stock_proveedor"], r["nombre"], r["categoria"])
    # ref presente como número? feed keys son strings; prueba también dígitos sin ceros
    for key in (prefix, digits):
        if key:
            k2 = key.lstrip("0") or key
            if k2 in feed:
                r = feed[k2]
                return (r["coste"], True, k2, r["stock_proveedor"], r["nombre"], r["categoria"])
    return (None, False, None, None, "", "")

def banda_precio(p):
    if p is None or p <= 0: return "sin_precio"
    if p < 10: return "<10"
    if p < 20: return "10-20"
    if p < 40: return "20-40"
    return ">40"

def pct(n, d):
    return (round(100.0 * n / d, 2) if d else 0.0)

def percentile(sorted_vals, q):
    if not sorted_vals: return None
    if len(sorted_vals) == 1: return sorted_vals[0]
    k = (len(sorted_vals) - 1) * q
    f = int(k); c = min(f + 1, len(sorted_vals) - 1)
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)

def md_table(headers, rows):
    out = ["| " + " | ".join(headers) + " |", "|" + "|".join(["---"] * len(headers)) + "|"]
    for r in rows:
        out.append("| " + " | ".join("" if v is None else str(v) for v in r) + " |")
    return "\n".join(out)

def fmt(v):
    if v is None: return ""
    if isinstance(v, float): return ("%.2f" % v)
    return str(v)

def main():
    repo = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="Auditoría de precios y márgenes Minerales (Vives Cortada) — offline, solo lectura.")
    ap.add_argument("--feed", default="/Users/christianvidalwolf/Stock/minerales_stock_20261127.csv")
    ap.add_argument("--es", default=os.path.join(repo, "catalogo_completo.csv"))
    ap.add_argument("--de", default=os.path.join(repo, "de_all_listing_report.tsv"))
    ap.add_argument("--fixed", default=os.path.join(repo, "fixed_prices.csv"))
    ap.add_argument("--ventas", default=os.path.join(repo, "ventas_2026.csv"))
    ap.add_argument("--fba-inv", default=os.path.join(repo, "inventario_fba.csv"))
    ap.add_argument("--competencia", default=os.path.join(repo, "otros_vendedores_ES_2026-11-05.csv"))
    ap.add_argument("--out", default=here)
    ap.add_argument("--referral", type=float, default=REFERRAL)
    args = ap.parse_args()
    REF = args.referral

    # ---------- cargar feed proveedor ----------
    feed, feed_stats = load_feed(args.feed)

    # ---------- precios fijos ----------
    fixed = defaultdict(dict)   # sku -> {pais: precio}
    n_fixed_rows = 0
    for row in read_csv(args.fixed, ";"):
        sku = (row.get("sku") or "").strip()
        pais = (row.get("pais") or "").strip().upper()
        precio = parse_num(row.get("precio"))
        if sku and pais and precio is not None:
            fixed[sku][pais] = precio; n_fixed_rows += 1

    # ---------- catálogo ES ----------
    es = {}
    for row in read_csv(args.es, ";"):
        sku = (first_key(row, "seller-sku", "seller_sku") or "").strip()
        if not sku or not is_minerales(sku): continue
        es[sku] = {
            "nombre": (first_key(row, "item-name", "item_name") or "").strip(),
            "price_raw": (first_key(row, "price") or "").strip(),
            "pvp": parse_num(first_key(row, "price")),
            "quantity": parse_int(first_key(row, "quantity")),
            "status": (first_key(row, "status") or "").strip(),
            "fulfillment": (first_key(row, "fulfillment-channel", "fulfillment_channel") or "").strip(),
            "asin": (first_key(row, "asin1") or "").strip(),
        }

    # ---------- catálogo DE ----------
    de = {}
    for row in read_csv(args.de, "\t"):
        sku = (first_key(row, "seller-sku", "seller_sku") or "").strip()
        if not sku or not is_minerales(sku): continue
        de[sku] = {
            "nombre": (first_key(row, "item-name", "item_name") or "").strip(),
            "price_raw": (first_key(row, "price") or "").strip(),
            "pvp": parse_num(first_key(row, "price")),
            "quantity": parse_int(first_key(row, "quantity")),
            "status": (first_key(row, "status") or "").strip(),
            "fulfillment": (first_key(row, "fulfillment-channel", "fulfillment_channel") or "").strip(),
            "asin": (first_key(row, "asin1") or "").strip(),
        }

    # ---------- ventas 2026 ----------
    units = defaultdict(int)
    n_sales_rows = n_sales_cancel = 0
    for row in read_csv(args.ventas, ";"):
        sku = (first_key(row, "sku", "SKU") or "").strip()
        if not sku: continue
        status = (first_key(row, "order-status", "order_status") or "").strip()
        n_sales_rows += 1
        if status.lower() == "cancelled":
            n_sales_cancel += 1; continue
        units[sku] += parse_int(first_key(row, "quantity", "Quantity"))

    # ---------- inventario FBA ----------
    fba_disp = {}
    fba_total = {}
    for row in read_csv(args.fba_inv, ";"):
        sku = (first_key(row, "SKU", "sku") or "").strip()
        if not sku: continue
        fba_disp[sku] = parse_int(first_key(row, "Disponible", "disponible"))
        fba_total[sku] = parse_int(first_key(row, "Total", "total"))

    # ---------- competencia (scan parcial) ----------
    comp_rows = read_csv(args.competencia, ";") if os.path.exists(args.competencia) else []

    # ---------- cruce con estimador propio del repo (opcional, read-only) ----------
    xcheck = {}
    xcheck_path = os.path.join(here, "margins_products.json")
    if os.path.exists(xcheck_path):
        try:
            snap = json.load(open(xcheck_path, encoding="utf-8"))
            for it in snap.get("items", []):
                xcheck[(it.get("sku") or "").strip()] = it
            xcheck_meta = {"generatedAt": snap.get("generatedAt"), "count": snap.get("count"),
                           "source": "margins:products (PricingService.getMarginsSnapshot -> productFees.getMyFeesEstimateForSKU + sellerboardCosts.getSellerboardCost); coste=Sellerboard, no feed proveedor; FBA ES"}
        except Exception:
            xcheck_meta = None
    else:
        xcheck_meta = None

    # ---------- universo de SKU ----------
    universe = set(es) | set(de) | set(fixed)
    for sku in list(fba_disp):
        if is_minerales(sku): universe.add(sku)
    # también incluir SKU fijos Minerales aunque no casen ES/DE
    universe = {s for s in universe if is_minerales(s)}
    skus = sorted(universe)

    # ---------- construir filas ----------
    rows = []
    for sku in skus:
        suf, prefix, digits = split_ref(sku)
        ref = prefix
        e = es.get(sku); d = de.get(sku)
        coste, ref_in_feed, ref_match, stock_prov, nombre_prov, categoria_prov = find_cost(feed, sku)
        coste_val = coste if (coste is not None and coste > 0) else None   # None => no se puede valorar

        # catálogo ES
        pvp_es_cat = e["pvp"] if e else None
        estado_es = e["status"] if e else "SIN_LISTING"
        ful_es = (e["fulfillment"] if e else "").upper()
        fba_es = (ful_es == "AMAZON_EU") or sku.upper().endswith("FBA")
        stock_es_cat = e["quantity"] if e else 0
        # stock amazon ES
        if fba_es:
            stock_amazon_es = fba_disp.get(sku, stock_es_cat)
        else:
            stock_amazon_es = stock_es_cat
        active_es = (estado_es == "Active")

        # catálogo DE
        pvp_de_cat = d["pvp"] if d else None
        estado_de = d["status"] if d else "SIN_LISTING"
        stock_de = d["quantity"] if d else 0

        # precios fijos
        pvp_fijo_es = fixed.get(sku, {}).get("ES")
        pvp_fijo_de = fixed.get(sku, {}).get("DE")
        pvp_fijo_fr = fixed.get(sku, {}).get("FR")
        pvp_fijo_it = fixed.get(sku, {}).get("IT")

        # efectivo
        pvp_es = pvp_fijo_es if (pvp_fijo_es is not None and pvp_fijo_es > 0) else pvp_es_cat
        pvp_de = pvp_fijo_de if (pvp_fijo_de is not None and pvp_fijo_de > 0) else pvp_de_cat

        # PVP sin IVA
        def net(p, vat): return (p / (1.0 + vat)) if (p is not None and p > 0) else None
        pvp_net_es = net(pvp_es, VAT_ES)
        pvp_net_de = net(pvp_de, VAT_DE)

        # margen bruto
        def margin(pnet):
            if pnet is None or coste_val is None: return (None, None)
            mb = pnet - coste_val
            return (mb, mb / pnet)
        margen_bruto_es, margen_pct_es = margin(pvp_net_es)
        margen_bruto_de, margen_pct_de = margin(pvp_net_de)

        # comisión 15% referidos + margen post comisión
        def post(pnet, mb):
            if pnet is None or mb is None: return (None, None, None)
            com = REF * pnet
            mp = mb - com
            return (com, mp, mp / pnet)
        com_es, mpc_es, mpcp_es = post(pvp_net_es, margen_bruto_es)
        com_de, mpc_de, mpcp_de = post(pvp_net_de, margen_bruto_de)

        # anomalías precio ES
        anom_precio_vacio_es = (e is not None) and (e["price_raw"].strip() == "" or pvp_es_cat is None) and pvp_fijo_es is None
        anom_precio_cero_es = (pvp_es_cat is not None and pvp_es_cat <= 0) and pvp_fijo_es is None
        anom_precio_absurdo_es = (pvp_es is not None and (pvp_es >= ABSURD_PRICE)) or anom_precio_cero_es or (e is not None and pvp_es_cat is None and pvp_fijo_es is None)
        ratio_es = (pvp_net_es / coste_val) if (pvp_net_es and coste_val) else None
        anom_ratio_extremo = (ratio_es is not None and ratio_es > RATIO_EXTREMO)

        anom_pvp_menor_igual_coste_es = (pvp_net_es is not None and coste_val is not None and pvp_net_es <= coste_val)
        anom_pvp_menor_igual_coste_de = (pvp_net_de is not None and coste_val is not None and pvp_net_de <= coste_val)
        anom_margen_bajo_es = (margen_pct_es is not None and margen_pct_es < MARGEN_MIN)
        anom_margen_bajo_de = (margen_pct_de is not None and margen_pct_de < MARGEN_MIN)

        anom_coste_cero = (ref_in_feed and (coste is not None and coste <= 0))
        anom_coste_desconocido = (not ref_in_feed) or coste is None or coste_val is None

        # contradicciones fixed vs catálogo
        anom_contradiccion_fixed_es = (pvp_es_cat is not None and pvp_es_cat > 0 and pvp_fijo_es is not None and abs(pvp_es_cat - pvp_fijo_es) > TOL)
        anom_contradiccion_fixed_de = (pvp_de_cat is not None and pvp_de_cat > 0 and pvp_fijo_de is not None and abs(pvp_de_cat - pvp_fijo_de) > TOL)
        anom_fixed_bajo_coste_es = (pvp_fijo_es is not None and coste_val is not None and net(pvp_fijo_es, VAT_ES) <= coste_val)
        anom_fixed_bajo_coste_de = (pvp_fijo_de is not None and coste_val is not None and net(pvp_fijo_de, VAT_DE) <= coste_val)

        # regla de país ES vs DE (efectivo)
        desviacion_pais_de = None
        anom_pais_de = False
        if pvp_es is not None and pvp_es > 0 and pvp_de is not None and pvp_de > 0:
            offset = 0.0 if fba_es else 5.0
            esperado_de = pvp_es + offset
            desviacion_pais_de = pvp_de - esperado_de
            anom_pais_de = abs(desviacion_pais_de) > TOL

        # stock sync
        sp = stock_prov if stock_prov is not None else None
        amazon_disponible = active_es and (stock_amazon_es or 0) > 0
        anom_prov_stock_amazon_agotado = (sp is not None and sp > 0 and not amazon_disponible)
        anom_prov_agotado_amazon_stock = (sp is not None and sp <= 0 and amazon_disponible)
        anom_stock_desync = anom_prov_stock_amazon_agotado or anom_prov_agotado_amazon_stock

        # ¿la unión por prefijo numérico parece correcta? solape de nombre Amazon vs proveedor + sanidad de margen
        nov = name_overlap(e["nombre"] if e else "", nombre_prov)
        if nov is None:
            nov = name_overlap(d["nombre"] if d else "", nombre_prov)
        margen_absurdo = (margen_pct_es is not None and (margen_pct_es < -0.5 or margen_pct_es > 0.95)) or anom_ratio_extremo or (ratio_es is not None and ratio_es < 0.05)
        anom_join_dudoso = bool(coste_val is not None and ((nov is not None and nov < 0.05) or margen_absurdo))
        name_overlap_val = round(nov, 3) if nov is not None else None

        unidades_2026 = units.get(sku, 0)

        # cruce estimador repo
        x = xcheck.get(sku)
        row = {
            "sku": sku, "ref": ref, "sufijo": suf or "",
            "ref_proveedor_casada": ref_match or "",
            "coste": CENT(coste_val) if coste_val is not None else (CENT(coste) if coste is not None else None),
            "coste_raw": CENT(coste) if coste is not None else None,
            "pvp_es": CENT(pvp_es) if pvp_es is not None else None,
            "pvp_de": CENT(pvp_de) if pvp_de is not None else None,
            "pvp_fijo_es": CENT(pvp_fijo_es) if pvp_fijo_es is not None else None,
            "pvp_fijo_de": CENT(pvp_fijo_de) if pvp_fijo_de is not None else None,
            "pvp_fijo_fr": CENT(pvp_fijo_fr) if pvp_fijo_fr is not None else None,
            "pvp_fijo_it": CENT(pvp_fijo_it) if pvp_fijo_it is not None else None,
            "margen_bruto_es": CENT(margen_bruto_es) if margen_bruto_es is not None else None,
            "margen_pct_es": round(margen_pct_es, 4) if margen_pct_es is not None else None,
            "margen_bruto_de": CENT(margen_bruto_de) if margen_bruto_de is not None else None,
            "margen_pct_de": round(margen_pct_de, 4) if margen_pct_de is not None else None,
            "unidades_2026": unidades_2026,
            "estado_es": estado_es,
            "stock_proveedor": sp if sp is not None else None,
            # extras
            "pvp_es_catalog": CENT(pvp_es_cat) if pvp_es_cat is not None else None,
            "pvp_de_catalog": CENT(pvp_de_cat) if pvp_de_cat is not None else None,
            "pvp_net_es": CENT(pvp_net_es) if pvp_net_es is not None else None,
            "pvp_net_de": CENT(pvp_net_de) if pvp_net_de is not None else None,
            "vat_es": VAT_ES, "vat_de": VAT_DE, "referral": REF,
            "comision_es": CENT(com_es) if com_es is not None else None,
            "margen_post_comision_es": CENT(mpc_es) if mpc_es is not None else None,
            "margen_pct_post_comision_es": round(mpcp_es, 4) if mpcp_es is not None else None,
            "comision_de": CENT(com_de) if com_de is not None else None,
            "margen_post_comision_de": CENT(mpc_de) if mpc_de is not None else None,
            "margen_pct_post_comision_de": round(mpcp_de, 4) if mpcp_de is not None else None,
            "ratio_pvp_coste_es": round(ratio_es, 3) if ratio_es is not None else None,
            "fba": bool(fba_es), "estado_de": estado_de,
            "stock_amazon_es": stock_amazon_es, "stock_amazon_de": stock_de,
            "nombre_amazon_es": e["nombre"] if e else "",
            "nombre_proveedor": nombre_prov, "categoria_proveedor": categoria_prov,
            "asin_es": e["asin"] if e else "",
            "ref_in_feed": bool(ref_in_feed),
            "banda_precio_es": banda_precio(pvp_es),
            "impacto_2026_margen_es": CENT((margen_bruto_es or 0.0) * unidades_2026) if margen_bruto_es is not None else None,
            # anomalías
            "anom_precio_vacio_es": bool(anom_precio_vacio_es),
            "anom_precio_cero_es": bool(anom_precio_cero_es),
            "anom_precio_absurdo_es": bool(anom_precio_absurdo_es),
            "anom_pvp_menor_igual_coste_es": bool(anom_pvp_menor_igual_coste_es),
            "anom_margen_bajo_es": bool(anom_margen_bajo_es),
            "anom_pvp_menor_igual_coste_de": bool(anom_pvp_menor_igual_coste_de),
            "anom_margen_bajo_de": bool(anom_margen_bajo_de),
            "anom_coste_cero": bool(anom_coste_cero),
            "anom_coste_desconocido": bool(anom_coste_desconocido),
            "anom_contradiccion_fixed_es": bool(anom_contradiccion_fixed_es),
            "anom_contradiccion_fixed_de": bool(anom_contradiccion_fixed_de),
            "anom_fixed_bajo_coste_es": bool(anom_fixed_bajo_coste_es),
            "anom_fixed_bajo_coste_de": bool(anom_fixed_bajo_coste_de),
            "anom_pais_de": bool(anom_pais_de),
            "desviacion_pais_de": CENT(desviacion_pais_de) if desviacion_pais_de is not None else None,
            "anom_ratio_extremo": bool(anom_ratio_extremo),
            "anom_stock_desync": bool(anom_stock_desync),
            "anom_prov_stock_amazon_agotado": bool(anom_prov_stock_amazon_agotado),
            "anom_prov_agotado_amazon_stock": bool(anom_prov_agotado_amazon_stock),
            "name_overlap": name_overlap_val,
            "anom_join_dudoso": bool(anom_join_dudoso),
            # cruce con estimador repo
            "xcheck_repo_price": CENT(x["price"]) if x and x.get("price") is not None else None,
            "xcheck_repo_fees_total": CENT(x["fees"]["total"]) if x and x.get("fees", {}).get("total") is not None else None,
            "xcheck_repo_margin": CENT(x["margin"]) if x and x.get("margin") is not None else None,
            "xcheck_repo_marginPct": round(x["marginPct"], 4) if x and x.get("marginPct") is not None else None,
            "xcheck_repo_landedCost": CENT(x["landedCost"]) if x and x.get("landedCost") is not None else None,
            "xcheck_repo_error": x.get("error") if x else None,
        }
        rows.append(row)

    # ---------- output CSV ----------
    os.makedirs(args.out, exist_ok=True)
    req = ["sku", "ref", "coste", "pvp_es", "pvp_de", "pvp_fijo_es", "margen_bruto_es", "margen_pct_es",
           "margen_bruto_de", "margen_pct_de", "unidades_2026", "estado_es", "stock_proveedor"]
    extra = [k for k in rows[0].keys() if k not in req] if rows else []
    fields = req + extra
    csv_path = os.path.join(args.out, "precios_margenes.csv")
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            out = {}
            for k in fields:
                v = r.get(k)
                if isinstance(v, bool): v = "true" if v else "false"
                out[k] = v
            w.writerow(out)

    # ---------- estadísticas ----------
    total = len(rows)
    val_es = [r for r in rows if r["margen_pct_es"] is not None]
    val_de = [r for r in rows if r["margen_pct_de"] is not None]
    pvp_es_list = sorted([r["pvp_es"] for r in rows if r["pvp_es"] is not None and r["pvp_es"] > 0])
    margen_es_list = sorted([r["margen_pct_es"] for r in val_es])
    margen_de_list = sorted([r["margen_pct_de"] for r in val_de])

    insuf_es = sum(1 for r in val_es if r["margen_pct_es"] < MARGEN_MIN)
    neg_es = sum(1 for r in val_es if r["margen_pct_es"] < 0)
    pvp_menor_coste_es = sum(1 for r in rows if r["anom_pvp_menor_igual_coste_es"])
    insuf_de = sum(1 for r in val_de if r["margen_pct_de"] < MARGEN_MIN)
    neg_de = sum(1 for r in val_de if r["margen_pct_de"] < 0)
    insuf_post_es = sum(1 for r in val_es if (r["margen_pct_post_comision_es"] is not None and r["margen_pct_post_comision_es"] < MARGEN_MIN))
    neg_post_es = sum(1 for r in val_es if (r["margen_pct_post_comision_es"] is not None and r["margen_pct_post_comision_es"] < 0))

    n_coste_cero = sum(1 for r in rows if r["anom_coste_cero"])
    n_coste_desconocido = sum(1 for r in rows if r["anom_coste_desconocido"])
    unidades_coste_cero = sum(r["unidades_2026"] for r in rows if r["anom_coste_cero"])
    unidades_coste_desconocido = sum(r["unidades_2026"] for r in rows if r["anom_coste_desconocido"])
    unidades_total = sum(r["unidades_2026"] for r in rows)

    # ---------- tramos de precio ----------
    bandas = ["<10", "10-20", "20-40", ">40", "sin_precio"]
    def banda_stats(scope):
        st = {b: {"skus": 0, "unidades": 0, "margen_bruto": 0.0, "con_margen": 0, "insuficiente": 0} for b in bandas}
        for r in scope:
            b = r["banda_precio_es"]
            st[b]["skus"] += 1; st[b]["unidades"] += r["unidades_2026"]
            if r["margen_bruto_es"] is not None:
                st[b]["margen_bruto"] += r["margen_bruto_es"]; st[b]["con_margen"] += 1
                if r["margen_pct_es"] is not None and r["margen_pct_es"] < MARGEN_MIN: st[b]["insuficiente"] += 1
        return st
    banda_rows = banda_stats(rows)

    # ---------- discrepancias de país ----------
    discrep = [r for r in rows if r["anom_pais_de"]]
    contrad_es = [r for r in rows if r["anom_contradiccion_fixed_es"]]
    contrad_de = [r for r in rows if r["anom_contradiccion_fixed_de"]]

    # ---------- competencia ----------
    def num(x): return parse_num(x)
    comp = []
    for r in comp_rows:
        tengo = (r.get("Tengo oferta") or "").strip().lower()
        terceros = num(r.get("Terceros (sin Amazon)")) or 0
        mi = num(r.get("Mi precio"))
        min3 = num(r.get("Precio más bajo tercero"))
        comparable = (tengo in ("sí", "si", "s", "yes")) and terceros > 0 and mi and mi > 0 and min3 and min3 > 0
        minerales = is_minerales((r.get("SKU") or "").strip())
        comp.append({"row": r, "comparable": bool(comparable), "minerales": minerales,
                     "mi": mi, "min3": min3, "encima": bool(comparable and mi > min3),
                     "delta": (mi - min3) if comparable else None})
    def comp_stats(scope):
        c = [x for x in scope if x["comparable"]]
        enc = [x for x in c if x["encima"]]
        return {"total_filas": len(scope), "comparables": len(c), "encima": len(enc),
                "pct_encima": pct(len(enc), len(c)), "delta_medio": round(statistics.mean([x["delta"] for x in enc]), 2) if enc else None,
                "delta_total": round(sum(x["delta"] for x in enc), 2) if enc else None,
                "delta_max": round(max([x["delta"] for x in enc]), 2) if enc else None}
    comp_all = comp_stats(comp)
    comp_min = comp_stats([x for x in comp if x["minerales"]])

    # ---------- competencia vs nuestro precio efectivo ----------
    # (además del Mi precio del scan, contrastar con nuestro pvp_es actual efectivo)
    pvp_by_sku = {r["sku"]: r["pvp_es"] for r in rows}
    enc_vs_nuestro = []
    for x in comp:
        if not x["comparable"]: continue
        sku = (x["row"].get("SKU") or "").strip()
        mi_nuestro = pvp_by_sku.get(sku)
        if mi_nuestro and mi_nuestro > 0 and x["min3"] > 0:
            enc_vs_nuestro.append(mi_nuestro - x["min3"])

    # ---------- top 30 ----------
    worst = sorted(val_es, key=lambda r: r["margen_pct_es"])[:30]
    best = sorted(val_es, key=lambda r: r["margen_pct_es"], reverse=True)[:30]

    def row_tbl(r, keys):
        return [fmt(r.get(k)) for k in keys]

    # =================== escribir resumen.md ===================
    L = []
    A = L.append
    A("# Auditoría de precios y márgenes — Minerales (Vives Cortada)")
    A("")
    A("Fecha: 2026-11-27 · Generado por `analiza_precios.py` (reproducible, offline, solo lectura). **NO se cambia ningún precio.**")
    A("")
    A("## Respuesta corta")
    pct_insuf = pct(insuf_es, len(val_es))
    pct_insuf_all = pct(insuf_es, total)
    pct_neg = pct(neg_es, len(val_es))
    A("- **% SKU con margen insuficiente o negativo (ES, margen bruto sobre PVP sin IVA < 20 %): "
      f"{pct_insuf}%** sobre {len(val_es)} SKU con margen computable "
      f"(margen insuficiente {insuf_es}; margen negativo/PVP≤coste {neg_es} = {pct_neg}%); "
      f"sobre TODO el universo ({total} SKU) = {pct_insuf_all}%.")
    A(f"- Margen insuficiente <20 % **tras comisión 15 %**: {pct(insuf_post_es, len(val_es))}% ; "
      f"negativo tras comisión: {pct(neg_post_es, len(val_es))}% (ES).")
    A(f"- **Coste no valorable**: {n_coste_desconocido} SKU sin coste (ref no casa o coste vacío/0) = {pct(n_coste_desconocido, total)}% ; "
      f"de ellos {n_coste_cero} tienen ref en feed con **coste 0,00 €** ; **unidades vendidas 2026 sobre SKU no valorables = {unidades_coste_desconocido}** "
      f"(coste 0,00 explícito: {unidades_coste_cero}) de {unidades_total} uds totales Minerales.")
    A(f"- Universo: {total} SKU Minerales (ES ∪ DE ∪ FBA ∪ fixed). "
      f"Con margen computable ES: {len(val_es)} ; DE: {len(val_de)}.")
    A("")
    A("## Metodología y supuestos (todas las cifras reproducibles)")
    A("")
    A("- **Coste** = `Precio (imp. excl.)` **sin IVA** del feed proveedor `minerales_stock_20261127.csv`, unido por "
      "`Referencia` = **prefijo numérico del SKU** (regex sufijo `(RGVCFBA|RGVC|VCIFBA|VCFBA|VCT|VCI|VC)$`; se prueba prefijo completo y dígitos iniciales; "
      f"`0,00`/vacío = no informado). Feed: {feed_stats['n_rows']} filas, {feed_stats['n_refs']} referencias distintas, "
      f"{feed_stats['n_empty_ref']} refs vacías, {feed_stats['n_dup_ref']} duplicadas (dedup quedando con coste>0).")
    A("- **IVA**: ES 21 %, DE 19 %. **PVP sin IVA = PVP efectivo / (1+IVA)**. Coste siempre sin IVA.")
    A("- **PVP efectivo**: `fixed_prices.csv` (`sku;pais;precio`) **manda sobre todo**; si no hay fijo, precio del catálogo. "
      "`pvp_fijo_es` = precio fijo ES. ES sin listing ⇒ `estado_es=SIN_LISTING`, PVP ES vacío.")
    A("- **Margen bruto simple**: `margen_bruto = PVP sin IVA − coste`; `margen_pct = margen_bruto / PVP sin IVA`. "
      "Vacío si coste no valorable o PVP no válido. Redondeo a céntimos; margen_pct a 4 decimales.")
    A(f"- **Comisión de Amazon**: estimador existente en el repo citado abajo; modelo reproducible offline = "
      f"**{REF*100:.0f} % comisión de referidos sobre PVP sin IVA** (fallback de la tarea; comisión real por categoría y tarifas FBA/closing no están en CSV). "
      "`margen_post_comision = PVP sin IVA − coste − comisión`; `margen_pct_post_comision = margen_pct − referral`. "
      "No se restan FBA fulfillment, closing, storage, ads ni devoluciones.")
    A("- **Margen insuficiente**: `margen_pct < 0,20`. **Negativo/pérdida directa**: `margen_bruto ≤ 0` (PVP sin IVA ≤ coste).")
    A("- **Regla de país** (docs/runbooks/listings-inactivos.md, CLAUDE.md, decisión 2026-10-21): **FBA DE=ES; FBM DE+5** "
      "(FR=IT=ES+2 FBA / +6,+7 FBM; no verificable offline sin catálogo FR/IT); `fixed_prices.csv` manda; tolerancia 0,01 €. "
      "`desviacion_pais_de` = PVP_DE − PVP_ES − offset. FBA = `fulfillment-channel==AMAZON_EU` o SKU `*FBA`.")
    A("- **Stock**: `stock_proveedor`=`Cantidad` feed (ref). `stock_amazon_es` = Disponible FBA (`inventario_fba.csv`) si FBA, si no `quantity`. "
      "'agotado Amazon' = status!=Active OR stock==0. `anom_stock_desync` = proveedor>0 & Amazon agotado, o proveedor=0 & Amazon con stock.")
    A("- **unidades_2026**: suma `quantity` de `ventas_2026.csv` por SKU, excluyendo `order-status=Cancelled`; todos los canales; no descuenta devoluciones. "
      f"({n_sales_rows} líneas de pedido Minerales+otros procesadas; {n_sales_cancel} canceladas excluidas.)")
    A("- **Impacto en €**: `impacto_2026_margen_es` = `margen_bruto_es × unidades_2026`. "
      "En `hallazgos.md` el impacto es hueco/daño ≈ unidades × (umbral − margen) o unidades × pérdida; se indica.")
    A("- **Tramos de precio** sobre PVP ES efectivo: `<10`, `10-20`, `20-40`, `>40`, `sin_precio`.")
    A("- **Precio claramente erróneo**: no numérico / vacío / `==0` / `>= 9.999` ; `anom_ratio_extremo` = PVP/coste > 20 (revisar join/error).")
    A("- **Contradicción fixed**: catálogo>0 AND fijo>0 AND |catálogo−fijo|>0,01 (ES y DE).")
    A("")
    A("### Estimador de comisiones/FBA encontrado en el repo (citado)")
    A("")
    A("- `backend/src/spapi/endpoints/productFees.ts` — `getMyFeesEstimateForSKU(...)` (POST `/products/fees/v0/listings/{SellerSKU}/feesEstimate`, "
      "`isAmazonFulfilled`; Product Fees API) + `extractFeeBreakdown(...)` → `totalFees`, `referralFee`, `fulfillmentFee`, `closingFee`, `perItemFee`.")
    A("- `backend/src/modules/pricing/pricing.service.ts` — `PricingService.getUnitMargin(...)`: `margin = price − fees.total − landedCost`, "
      "`landedCost = unitCost + domesticShippingCost`, `marginPct = margin/price`; `getMarginsSnapshot(...)` publica `margins:products`; `feesEstimateWithRetry` (FEES_ATTEMPTS=3).")
    A("- `backend/src/lib/sellerboardCosts.ts` — `getSellerboardCost(sku)`: coste desde snapshots Supabase `costs:products:*` (Sellerboard): "
      "`unitCost`, `vatRate`, `domesticShippingCost`, `restOfWorldShippingCost`. **En esta auditoría el coste es el feed proveedor (Vives Cortada), no Sellerboard.**")
    A("- `backend/scripts/build-costs-index.ts` (`npm run build:costs-index`) — construye `costs:products:index` (SKU→chunk) desde `costs:products:NNNN`+`costs:products:meta`.")
    A("- Módulo `backend/src/modules/advertising/` — costes de **advertising** (ACoS/ads, `ads-*.ts`); **aparte de comisión+FBA; no se resta** en el margen solicitado.")
    A("- **Este script es offline** sobre los CSV dados; NO llama a Amazon. Usa el **fallback 15 % referidos** documentado. "
      "Por eso, además, `pricing.service.ts` `getMarginsSnapshot` (Product Fees API real) se cruza read-only si existe `margins_products.json`.")
    if xcheck_meta:
        A("")
        A("### Cruce read-only con el estimador propio del repo (`margins:products`)")
        A("")
        A(f"- Snapshot `margins_products.json`: {xcheck_meta['count']} items, generado {xcheck_meta['generatedAt']} por `PricingService.getMarginsSnapshot` "
          f"(Product Fees API real + coste Sellerboard; FBA ES). {xcheck_meta['source']}.")
        A("- Columnas `xcheck_repo_*`. Comisión real total Amazon (`xcheck_repo_fees_total`) vs comisión 15 %: ver `hallazgos.md`. "
          "El margen principal del informe NO usa este snapshot (coste proveedor, no Sellerboard; ES FBA solo).")
    A("")
    A("## Percentiles PVP ES (efectivo, €)")
    ps = pvp_es_list
    rows_p = [["n", len(ps)], ["min", fmt(round(ps[0], 2)) if ps else ""], ["p5", fmt(round(percentile(ps, .05), 2)) if ps else ""],
              ["p10", fmt(round(percentile(ps, .10), 2)) if ps else ""], ["p25", fmt(round(percentile(ps, .25), 2)) if ps else ""],
              ["p50 (mediana)", fmt(round(percentile(ps, .50), 2)) if ps else ""], ["p75", fmt(round(percentile(ps, .75), 2)) if ps else ""],
              ["p90", fmt(round(percentile(ps, .90), 2)) if ps else ""], ["p95", fmt(round(percentile(ps, .95), 2)) if ps else ""],
              ["p99", fmt(round(percentile(ps, .99), 2)) if ps else ""], ["max", fmt(round(ps[-1], 2)) if ps else ""],
              ["media", fmt(round(statistics.mean(ps), 2)) if ps else ""]]
    A(md_table(["Percentil PVP ES", "€"], rows_p))
    A("")
    A("## Percentiles margen (margen_pct, sobre PVP sin IVA)")
    def pct_table(name, vals):
        return [name, len(vals), fmt(round(percentile(vals, .05) * 100, 2)) if vals else "", fmt(round(percentile(vals, .25) * 100, 2)) if vals else "",
                fmt(round(percentile(vals, .50) * 100, 2)) if vals else "", fmt(round(percentile(vals, .75) * 100, 2)) if vals else "",
                fmt(round(percentile(vals, .95) * 100, 2)) if vals else "", fmt(round(statistics.mean(vals) * 100, 2)) if vals else ""]
    A(md_table(["margen", "n", "p5 %", "p25 %", "p50 %", "p75 %", "p95 %", "media %"],
               [pct_table("margen_pct_es (bruto)", margen_es_list), pct_table("margen_pct_de (bruto)", margen_de_list)]))
    A("")
    A("## Distribución por tramos de precio (PVP ES efectivo)")
    A("")
    rows_b = []
    for b in bandas:
        s = banda_rows[b]
        rows_b.append([b, s["skus"], pct(s["skus"], total), s["unidades"], pct(s["unidades"], unidades_total),
                       round(s["margen_bruto"], 2), s["con_margen"], s["insuficiente"], pct(s["insuficiente"], s["con_margen"])])
    A(md_table(["tramo", "SKU", "% SKU", "unidades_2026", "% unidades", "margen bruto acumulado EUR (suma por SKU, NO ponderado por ventas; incl. union dudosa)", "SKU con margen", "margen insuficiente", "% insuficiente"], rows_b))
    A("")
    conc_sku = max(bandas, key=lambda b: banda_rows[b]["skus"])
    conc_uni = max(bandas, key=lambda b: banda_rows[b]["unidades"])
    A(f"**Tramo donde se concentra el catálogo**: por nº de SKU = **{conc_sku}** ({banda_rows[conc_sku]['skus']} SKU); "
      f"por unidades vendidas 2026 = **{conc_uni}** ({banda_rows[conc_uni]['unidades']} uds).")
    A("")
    A("## Top 30 SKU con PEOR margen (margen_pct_es ascendente; solo con margen computable)")
    keys = ["sku", "ref", "coste", "pvp_es", "pvp_net_es", "margen_bruto_es", "margen_pct_es", "margen_pct_post_comision_es", "unidades_2026", "impacto_2026_margen_es", "estado_es", "nombre_amazon_es"]
    A(md_table(keys, [row_tbl(r, keys) for r in worst]))
    A("")
    A("## Top 30 SKU con MEJOR margen (margen_pct_es descendente)")
    A(md_table(keys, [row_tbl(r, keys) for r in best]))
    A("")
    A("## Discrepancias de país ES vs DE (regla FBA DE=ES / FBM DE+5; precios efectivos; tolerancia 0,01 €)")
    A("")
    A(f"SKU con `anom_pais_de`: **{len(discrep)}** de {sum(1 for r in rows if r['desviacion_pais_de'] is not None)} comparables. "
      f"Sobre-precio DE total € = {round(sum(r['desviacion_pais_de'] for r in discrep if r['desviacion_pais_de']>0),2)} ; "
      f"infra-precio DE total € = {round(sum(r['desviacion_pais_de'] for r in discrep if r['desviacion_pais_de']<0),2)}.")
    dk = ["sku", "ref", "fba", "pvp_es", "pvp_de", "desviacion_pais_de", "pvp_fijo_es", "pvp_fijo_de", "unidades_2026", "margen_pct_es", "margen_pct_de"]
    A(md_table(dk, [row_tbl(r, dk) for r in sorted(discrep, key=lambda r: abs(r["desviacion_pais_de"]), reverse=True)[:40]]))
    A("")
    A("## Contradicciones entre catálogo y fixed_prices.csv")
    A("")
    A(f"- ES: **{len(contrad_es)}** SKU con precio catálogo != precio fijo ES. DE: **{len(contrad_de)}**.")
    A(f"- fixed_prices con precio bajo coste (PVP sin IVA <= coste): ES {sum(1 for r in rows if r['anom_fixed_bajo_coste_es'])} ; DE {sum(1 for r in rows if r['anom_fixed_bajo_coste_de'])}.")
    ck = ["sku", "ref", "pvp_es_catalog", "pvp_fijo_es", "pvp_es", "pvp_de_catalog", "pvp_fijo_de", "pvp_de", "unidades_2026"]
    merged = sorted({r["sku"]: r for r in contrad_es + contrad_de}.values(), key=lambda r: r["unidades_2026"], reverse=True)[:30]
    A(md_table(ck, [row_tbl(r, ck) for r in merged]))
    A("")
    A("## Anomalías (recuento sobre universo " + str(total) + " SKU)")
    A("")
    anom_keys = ["anom_precio_vacio_es", "anom_precio_cero_es", "anom_precio_absurdo_es", "anom_pvp_menor_igual_coste_es",
                 "anom_margen_bajo_es", "anom_pvp_menor_igual_coste_de", "anom_margen_bajo_de", "anom_coste_cero",
                 "anom_coste_desconocido", "anom_contradiccion_fixed_es", "anom_contradiccion_fixed_de",
                 "anom_fixed_bajo_coste_es", "anom_fixed_bajo_coste_de", "anom_pais_de", "anom_ratio_extremo",
                 "anom_join_dudoso",
                 "anom_stock_desync", "anom_prov_stock_amazon_agotado", "anom_prov_agotado_amazon_stock"]
    arows = []
    for k in anom_keys:
        n = sum(1 for r in rows if r[k])
        u = sum(r["unidades_2026"] for r in rows if r[k])
        arows.append([k, n, pct(n, total), u])
    A(md_table(["anomalía", "SKU", "% SKU", "unidades_2026 afectadas"], arows))
    A("")
    A("## Coste 0,00 / no informado y peso en ventas")
    A("")
    A(f"- SKU con ref en feed y **coste 0,00 €**: **{n_coste_cero}** ({pct(n_coste_cero,total)}%) ; unidades vendidas 2026 = **{unidades_coste_cero}**.")
    A(f"- SKU **sin coste** (ref no casa o vacío o no numérico o 0): **{n_coste_desconocido}** ({pct(n_coste_desconocido,total)}%) ; unidades vendidas 2026 = **{unidades_coste_desconocido}**.")
    A(f"- unidades_2026 total Minerales = {unidades_total}.")
    A("")
    A("## Stock: proveedor vs Amazon (ES)")
    A("")
    A(f"- proveedor con stock>0 pero Amazon agotado/sin listing/bloqueado: **{sum(1 for r in rows if r['anom_prov_stock_amazon_agotado'])}** ; unidades prov perdidas = {sum(r['stock_proveedor'] for r in rows if r['anom_prov_stock_amazon_agotado'] and r['stock_proveedor'])}.")
    A(f"- proveedor sin stock (0) pero Amazon con stock: **{sum(1 for r in rows if r['anom_prov_agotado_amazon_stock'])}**.")
    A("")
    A("## Competencia — `otros_vendedores_ES_2026-11-05.csv` (scan parcial 26 filas; ANECDÓTICO, no conclusión estadística)")
    A("")
    A("Comparable = Tengo oferta=Sí AND Terceros(sin Amazon)>0 AND Mi precio>0 AND Precio más bajo tercero>0. "
      "Encima del mercado = Mi precio > Precio más bajo tercero. Δ = Mi precio − Precio más bajo tercero.")
    A("")
    A(md_table(["ámbito", "filas", "comparables", "encima del mercado", "% encima", "Δ medio € (encima)", "Δ total €", "Δ máx €"],
               [["todos", comp_all["total_filas"], comp_all["comparables"], comp_all["encima"], comp_all["pct_encima"], comp_all["delta_medio"], comp_all["delta_total"], comp_all["delta_max"]],
                ["solo Minerales", comp_min["total_filas"], comp_min["comparables"], comp_min["encima"], comp_min["pct_encima"], comp_min["delta_medio"], comp_min["delta_total"], comp_min["delta_max"]]]))
    A("")
    A("Detalle SKU Minerales comparables (scan):")
    ck2 = ["SKU", "Mi precio", "Precio más bajo tercero", "Buy Box"]
    dm = []
    for x in comp:
        if x["minerales"] and x["comparable"]:
            dm.append([x["row"].get("SKU"), fmt(x["mi"]), fmt(x["min3"]), x["row"].get("Buy Box")])
    A(md_table(ck2, dm))
    A("")
    if enc_vs_nuestro:
        A(f"Cruce con nuestro PVP ES efectivo actual (no el Mi precio del scan): encima en {sum(1 for d in enc_vs_nuestro if d>0)}/{len(enc_vs_nuestro)} ; "
          f"Δ medio {round(statistics.mean(enc_vs_nuestro),2)} € ; Δ total {round(sum(enc_vs_nuestro),2)} €.")
        A("")
    # ---------- validación vs estimador repo ----------
    xs = [r for r in rows if r["xcheck_repo_fees_total"] is not None]
    repo_tot = []
    if xs:
        A("## Validación comisión 15 % vs estimador propio del repo (real Product Fees API; snapshot `margins:products`)")
        A("")
        com15 = [round((r["pvp_net_es"] * REF), 2) for r in xs if r["pvp_net_es"] is not None]
        repo_tot = [r["xcheck_repo_fees_total"] for r in xs if r["xcheck_repo_fees_total"] is not None]
        # alinear pares donde ambos disponibles
        pairs = [(round(r["pvp_net_es"] * REF, 2), r["xcheck_repo_fees_total"], r["xcheck_repo_price"]) for r in xs if r["pvp_net_es"] is not None and r["xcheck_repo_fees_total"] is not None]
        if pairs:
            n_repo_higher = sum(1 for c, t, p in pairs if t > c + TOL)
            A(f"- SKU cruzados: {len(pairs)} (Minerales con datos en `margins:products`).")
            A(f"- Comisión 15 % PVP-neto (media {round(statistics.mean([c for c,_,_ in pairs]),2)} €) vs **total real Amazon** `fees.total` "
              f"(media {round(statistics.mean([t for _,t,_ in pairs]),2)} € incl. FBA/closing; media repo sobre su propio precio/coste). "
              f"repo total > comisión 15 % en {n_repo_higher}/{len(pairs)}.")
            A(f"- Margen repo medio {round(statistics.mean([r['xcheck_repo_marginPct'] for r in xs if r['xcheck_repo_marginPct'] is not None])*100,2)} % "
              f"(total fees + coste Sellerboard, FBA ES) — NO comparable 1:1 con nuestro 15 % offline; indica que el modelo 15 % **subestima** tarifas reales. "
              f"Conclusión: usar `getUnitMargin`/Product Fees API para cifras finas.")
        A("")
    A("## Fichero `precios_margenes.csv`")
    A("")
    A("Columnas obligatorias primero: `sku, ref, coste, pvp_es, pvp_de, pvp_fijo_es, margen_bruto_es, margen_pct_es, margen_bruto_de, margen_pct_de, "
      "unidades_2026, estado_es, stock_proveedor`. Luego extras (`pvp_*_catalog`, `pvp_net_*`, comisión/margen post-comisión, `anom_*`, `xcheck_*`). "
      "Vacío = no disponible/no computable. Dinero a céntimos.")

    with open(os.path.join(args.out, "resumen.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")


    # =================== datos para hallazgos (stdout) ===================
    stats = {
        "total": total, "val_es": len(val_es), "val_de": len(val_de),
        "insuf_es": insuf_es, "neg_es": neg_es, "pvp_menor_coste_es": pvp_menor_coste_es,
        "pct_insuf": pct_insuf, "pct_insuf_all": pct_insuf_all, "pct_neg": pct_neg,
        "insuf_post_es": insuf_post_es, "neg_post_es": neg_post_es, "pct_insuf_post": pct(insuf_post_es, len(val_es)),
        "n_coste_cero": n_coste_cero, "n_coste_desconocido": n_coste_desconocido,
        "unidades_coste_cero": unidades_coste_cero, "unidades_coste_desconocido": unidades_coste_desconocido,
        "unidades_total": unidades_total,
        "n_anom_pais_de": len(discrep), "n_contrad_es": len(contrad_es), "n_contrad_de": len(contrad_de),
        "n_precio_vacio": sum(1 for r in rows if r["anom_precio_vacio_es"]),
        "n_precio_absurdo": sum(1 for r in rows if r["anom_precio_absurdo_es"]),
        "n_ratio_extremo": sum(1 for r in rows if r["anom_ratio_extremo"]),
        "n_stock_prov_amazon_agotado": sum(1 for r in rows if r["anom_prov_stock_amazon_agotado"]),
        "n_stock_prov_agotado_amazon_stock": sum(1 for r in rows if r["anom_prov_agotado_amazon_stock"]),
        "n_fixed_bajo_coste_es": sum(1 for r in rows if r["anom_fixed_bajo_coste_es"]),
        "n_fixed_bajo_coste_de": sum(1 for r in rows if r["anom_fixed_bajo_coste_de"]),
        "conc_sku": conc_sku, "conc_uni": conc_uni,
        "comp": comp_all, "comp_min": comp_min, "comp_vs_nuestro_n": len(enc_vs_nuestro),
        "comp_vs_nuestro_encima": sum(1 for d in enc_vs_nuestro if d > 0), "comp_vs_nuestro_delta": round(sum(enc_vs_nuestro), 2),
        "feed_stats": feed_stats, "n_fixed_rows": n_fixed_rows, "xcheck_meta": xcheck_meta, "xcheck_n": len(xs) if xs else 0,
        "xcheck_repo_total_mean": round(statistics.mean(repo_tot), 2) if repo_tot else None,
        "csv_path": csv_path,
        # apoyo para hallazgos
        "worst": [ {k: r[k] for k in ["sku","ref","coste","pvp_es","pvp_net_es","margen_bruto_es","margen_pct_es","unidades_2026","impacto_2026_margen_es","nombre_amazon_es","anom_ratio_extremo","anom_coste_desconocido"]} for r in worst],
        "best": [ {k: r[k] for k in ["sku","ref","coste","pvp_es","pvp_net_es","margen_bruto_es","margen_pct_es","unidades_2026","nombre_amazon_es"]} for r in best],
        "bandas": banda_rows,
    }
    # impacto agregado (huecos) para hallazgos
    insuf = [r for r in val_es if r["margen_pct_es"] < MARGEN_MIN]
    stats["impacto_total_margen_insuficiente"] = round(sum((r["margen_pct_es"] * r["pvp_net_es"] * r["unidades_2026"]) for r in insuf if r["pvp_net_es"]), 2)
    stats["perdida_total_pvp_menor_coste"] = round(sum(((r["coste"] - r["pvp_net_es"]) * r["unidades_2026"]) for r in rows if r["anom_pvp_menor_igual_coste_es"] and r["pvp_net_es"] and r["coste"]), 2)
    stats["unidades_margen_insuficiente"] = sum(r["unidades_2026"] for r in insuf)
    stats["unidades_pvp_menor_coste"] = sum(r["unidades_2026"] for r in rows if r["anom_pvp_menor_igual_coste_es"])
    # hueco a 20%: suma (0.20 - margen_pct)*pvp_net*unidades para insuficientes
    stats["hueco_a_20pct_total"] = round(sum(((MARGEN_MIN - r["margen_pct_es"]) * r["pvp_net_es"] * r["unidades_2026"]) for r in insuf if r["pvp_net_es"] and r["margen_pct_es"] is not None), 2)
    # hueco tras comision
    insuf_post = [r for r in val_es if r["margen_pct_post_comision_es"] is not None and r["margen_pct_post_comision_es"] < MARGEN_MIN]
    stats["hueco_post_comision_a_20pct_total"] = round(sum(((MARGEN_MIN - r["margen_pct_post_comision_es"]) * r["pvp_net_es"] * r["unidades_2026"]) for r in insuf_post if r["pvp_net_es"]), 2)
    stats["perdida_total_post_comision_negativo"] = round(sum((-(r["margen_post_comision_es"]) * r["unidades_2026"]) for r in val_es if r["margen_post_comision_es"] is not None and r["margen_post_comision_es"] < 0), 2)
    # coste 0 SKUs lista
    stats["coste_cero_skus"] = sorted([r["sku"] for r in rows if r["anom_coste_cero"]])[:50]
    stats["coste_desconocido_skus_unidades"] = sorted([(r["sku"], r["unidades_2026"]) for r in rows if r["anom_coste_desconocido"]], key=lambda t: t[1], reverse=True)[:15]
    # país deviation impacto
    stats["pais_delta_total_pos"] = round(sum(r["desviacion_pais_de"] for r in discrep if r["desviacion_pais_de"] and r["desviacion_pais_de"] > 0), 2)
    stats["pais_delta_total_neg"] = round(sum(r["desviacion_pais_de"] for r in discrep if r["desviacion_pais_de"] and r["desviacion_pais_de"] < 0), 2)
    # stock impacto
    # subset con unión limpia (no anom_join_dudoso) para cifras robustas
    val_es_clean = [r for r in val_es if not r["anom_join_dudoso"]]
    insuf_es_clean = sum(1 for r in val_es_clean if r["margen_pct_es"] < MARGEN_MIN)
    neg_es_clean = sum(1 for r in val_es_clean if r["margen_pct_es"] < 0)
    stats["n_anom_join_dudoso"] = sum(1 for r in rows if r["anom_join_dudoso"])
    stats["val_es_clean"] = len(val_es_clean); stats["insuf_es_clean"] = insuf_es_clean; stats["neg_es_clean"] = neg_es_clean
    stats["pct_insuf_clean"] = pct(insuf_es_clean, len(val_es_clean)); stats["pct_neg_clean"] = pct(neg_es_clean, len(val_es_clean))
    stats["unidades_margen_insuficiente_clean"] = sum(r["unidades_2026"] for r in val_es_clean if r["margen_pct_es"] < MARGEN_MIN)
    stats["rows_sample_path"] = csv_path

    with open(os.path.join(args.out, "_stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=1)

    write_hallazgos(os.path.join(args.out, "hallazgos.md"), rows, stats, REF)

    print(json.dumps({k: stats[k] for k in ["total","val_es","insuf_es","neg_es","pct_insuf","pct_insuf_all","n_coste_cero","n_coste_desconocido","unidades_coste_desconocido","unidades_total","n_anom_pais_de","n_contrad_es","n_contrad_de","n_stock_prov_amazon_agotado","n_stock_prov_agotado_amazon_stock","conc_sku","conc_uni","csv_path"]}, ensure_ascii=False, indent=1))
    print("comp_all", comp_all); print("comp_min", comp_min)
    print("wrote", csv_path, os.path.join(args.out, "resumen.md"))


def write_hallazgos(path, rows, stats, REF):
    """10 hallazgos accionables con impacto en euros (unidades x margen) + arreglo. Reproducible desde precios_margenes.csv + _stats.json."""
    def f(x):
        try: return float(x)
        except (TypeError, ValueError): return None
    def u(r):
        try: return int(r["unidades_2026"] or 0)
        except (TypeError, ValueError): return 0
    def eur(x): return "%.2f" % round((x or 0.0), 2)

    val = [r for r in rows if r["margen_pct_es"] is not None]
    clean = [r for r in val if not r["anom_join_dudoso"]]
    insuf = sorted([r for r in clean if r["margen_pct_es"] < MARGEN_MIN],
                   key=lambda r: ((MARGEN_MIN - r["margen_pct_es"]) * (r["pvp_net_es"] or 0) * u(r)), reverse=True)
    # hueco a 20% en euros 2026 (unidades x (0.20 - margen))
    hueco20 = round(sum(((MARGEN_MIN - r["margen_pct_es"]) * (r["pvp_net_es"] or 0) * u(r)) for r in insuf if r["pvp_net_es"]), 2)
    neg = [r for r in clean if r["margen_pct_es"] < 0]
    perdida = round(sum((((r["coste"] or 0) - (r["pvp_net_es"] or 0)) * u(r)) for r in neg if r["coste"] is not None and r["pvp_net_es"]), 2)
    margen_total_2026 = round(sum((r["margen_bruto_es"] or 0) * u(r) for r in clean), 2)
    revenue_total_2026 = round(sum((r["pvp_net_es"] or 0) * u(r) for r in clean if r["pvp_net_es"]), 2)
    unidades_clean = sum(u(r) for r in clean)

    L = []
    A = L.append
    A("# Hallazgos accionables — Minerales (Vives Cortada) · precios y márgenes")
    A("")
    A("Fecha 2026-11-27 · generado por `analiza_precios.py`. **Solo lectura; no se cambia ningún precio.**")
    A("**Impacto en euros** = `unidades_2026 x margen` (o `unidades x hueco`/`unidades x perdida`); `unidades_2026` = unidades vendidas en `ventas_2026.csv` excl. canceladas, Minerales. "
      "Cifras **realizadas 2026** (con los pocos SKU con ventas) + **riesgo estructural** (SKU sin ventas que hoy quedarían con margen insuficiente). "
      "Margen = margen bruto sobre PVP sin IVA; 'tras comision' = menos " + str(int(REF*100)) + " % referidos. Coste proveedor sin IVA; IVA ES 21 %/DE 19 %.")
    A("")
    A("> **Ventas residuales**: " + str(stats["unidades_total"]) + " uds Minerales en 2026 (" + str(unidades_clean) + " en SKU con margen computable y union limpia); "
      "margen bruto total 2026 (ES, limpio) = **EUR " + eur(margen_total_2026) + "** sobre ingreso neto **EUR " + eur(revenue_total_2026) + "**. "
      "Por eso, varios hallazgos de margen tienen impacto realizado ~EUR 0 pero riesgo estructural.")
    A("> **Union de coste honesta**: la regla 'prefijo numerico = Referencia' produce **" + str(stats["n_anom_join_dudoso"]) + " SKU con union dudosa** "
      "(`anom_join_dudoso`, p.ej. `5353VC` vs ref 5353; `5832VC` vs ref 5832; `4830VC` vs ref 4830): nombres no coinciden y/o margen absurdo. "
      "Cifras globales se dan **brutas (regla tarea)** y **limpias (`anom_join_dudoso=false`)**; priorizar la limpia.")
    A("")
    # 1
    A("1. **Margen insuficiente masivo pero ventas casi nulas: corregir precio en los SKU que SI venden y poner suelo en los que no.** "
      "ES margen bruto <20 % sobre PVP sin IVA: **" + str(stats["insuf_es"]) + "/" + str(stats["val_es"]) + " = " + str(stats["pct_insuf"]) + " %** (limpio: **" + str(stats["insuf_es_clean"]) + "/" + str(stats["val_es_clean"]) + " = " + str(stats["pct_insuf_clean"]) + " %**); "
      "margen negativo (PVP<=coste): **" + str(stats["neg_es"]) + "** (limpio **" + str(stats["neg_es_clean"]) + "**). "
      "Tras comision 15 % referidos, <20 % sube a **" + str(stats["pct_insuf_post"]) + " %**. "
      "Hueco a 20 % 2026 (unidades x (0.20 - margen)) = **EUR " + eur(hueco20) + "** (clean); realizado negativo = EUR " + eur(-perdida) + ". "
      "Solo " + str(sum(1 for r in insuf if u(r) > 0)) + " SKU insuficiente con ventas 2026. "
      "**Arreglo**: revisar lista `margen_pct_es<0.20`; subir precio al minimo para >=20 % (o 30 % para cubrir comision+FBA); "
      "registrar en `fixed_prices.csv` TODOS los pares SKU-pais (ES/DE/FR/IT) y publicar; NO bajar precio. "
      "Peores (margen_pct_es asc, limpio): " + ", ".join(r["sku"] for r in sorted(clean, key=lambda r: r["margen_pct_es"])[:8]) + ".")
    A("")
    # 2
    nj = [r for r in rows if r["anom_join_dudoso"]]
    A("2. **La union de coste por 'prefijo numerico = Referencia' no es fiable: " + str(stats["n_anom_join_dudoso"]) + " SKU con union dudosa producen margenes absurdos.** "
      "Ejemplos `5353VC` (Amazon 'Calcita Naranja pack' vs proveedor ref 5353 'Varita Dragon'; PVP 14,95 vs coste 4.049,59 -> -326 %), "
      "`5832VC` (Moldavita vs 'Colgante Plata'; PVP 4.454,80 vs coste 3,31 -> 99,9 %), `4830VC` (Colgante Obsidiana vs 'Formas Platonicas Gigante'; PVP 12,95 vs 1.206,61), "
      "`10000VCT` (coste 0,00 no informado). `anom_ratio_extremo` (PVP/coste>20) = " + str(stats["n_ratio_extremo"]) + ". "
      "**Impacto**: falsea cifras de margen; no refleja necesariamente precio erroneo. "
      "**Arreglo**: validar `nombre_proveedor` vs `nombre_amazon_es` (`name_overlap`), contrastar `ref` contra feed Vives Cortada, "
      "excluir `anom_join_dudoso`, y confirmar coste real antes de tocar precios. No usar estos SKU para decisiones de margen.")
    A("")
    # 3
    nc0 = stats["n_coste_cero"]; ncd = stats["n_coste_desconocido"]
    A("3. **Coste no valorable: " + str(ncd) + " SKU (" + str(pct(ncd, stats["total"])) + " %); " + str(nc0) + " con coste 0,00 explicito en feed; " + str(stats["unidades_coste_desconocido"]) + " uds 2026 afectadas (" + str(stats["unidades_coste_cero"]) + " con coste 0,00).** "
      "Sin coste no se puede calcular margen; pueden ser precio infravalorado y no se ven. "
      "**Impacto**: ceguera de margen sobre ~45 % del catalogo + " + str(stats["unidades_coste_desconocido"]) + " uds vendidas sin valoracion. "
      "**Arreglo**: completar `Precio (imp. excl.)` en Vives Cortada; casar `ref` numerica; verificar que `prefijo numerico=Referencia`; "
      "usar como coste de respaldo `getSellerboardCost` (`backend/src/lib/sellerboardCosts.ts`, snapshots Sellerboard `costs:products:*`, `npm run build:costs-index`).")
    A("")
    # 4
    A("4. **Precio contradictorio con `fixed_prices.csv`: fixed manda pero el catalogo difiere.** "
      "ES " + str(stats["n_contrad_es"]) + " SKU; DE " + str(stats["n_contrad_de"]) + " SKU (|catalogo - fijo|>0,01 EUR). "
      "Ejemplos `10006VC` (catalogo ES 11,95 vs fijo 13,99), `12606VC` (3,95 vs 6,00), `10199VC` (9,95 vs 10,99). "
      "Si `fixed_prices` manda, **Amazon real puede estar cobrando el precio de catalogo** (no el fijo) -> margen real menor o regla de pais rota. "
      "**Impacto**: margen calculado sobre precio fijo != precio efectivo real; " + str(stats["n_contrad_es"] + stats["n_contrad_de"]) + " pares afectados. "
      "**Arreglo**: alinear catalogo con `fixed_prices.csv`, publicar `python3 price_overrides.py publish-fixed`, "
      "`clear-manual` overrides contradictorios, `enforce:price-bounds`; verificar precio efectivo con `listing:status`. NO escribir precios sin registrar en `fixed_prices.csv`.")
    A("")
    # 5
    nc0_units = stats["unidades_coste_cero"]
    A("5. **Regla de pais ES vs DE rota en " + str(stats["n_anom_pais_de"]) + " SKU (FBA DE=ES; FBM DE+5; fixed manda; tol 0,01 EUR).** "
      "`desviacion_pais_de` total sobre-precio DE **EUR " + eur(stats["pais_delta_total_pos"]) + "** ; infra-precio DE **EUR " + eur(stats["pais_delta_total_neg"]) + "**. "
      "Mayores: `5984VC` (ES 8,45 / DE 243,90, +230,45), `7336VC` (781,50/934,80, +148,30), `6666VC` (412,80/496,10, +78,30), `6664VC`, `6668VC`. "
      "FR/IT no verificables offline (sin catalogo FR/IT). "
      "**Impacto**: margen DE distinto; `replicate:fba` no reprecia ofertas previas; sobre-precio DE pierde ventas; infra-precio resta margen. "
      "**Arreglo**: reaplicar `npm run replicate:fba` (DE=ES/FR/IT=ES+2 FBA) o corregir `fixed_prices` por pais; FBM aplicar DE+5/FR+6/IT+7 con suelo FBM 1,05xFBA; respetar `rules:manual-price:*`.")
    A("")
    # 6
    A("6. **Stock desincronizado: proveedor vs Amazon.** "
      "proveedor stock>0 pero Amazon agotado/sin listing/inactivo: **" + str(stats["n_stock_prov_amazon_agotado"]) + " SKU**; "
      "proveedor sin stock (0) pero Amazon con stock: **" + str(stats["n_stock_prov_agotado_amazon_stock"]) + " SKU**. "
      "Ejemplo `10006VCFBA` (stock proveedor 632, sin listing ES FBA), `1007VCFBA` (proveedor 408, ES Inactive pero vendio 2 uds). "
      "**Impacto**: ventas perdidas (incl. con margen) y riesgo de vender sin reaprovisionar; proveedor-stock no garantiza vendibilidad. "
      "**Arreglo**: `watch:inactive-fba`/`listing:status`, reactivar `listings:reactivate`, crear oferta FBA `replicate:fba`, "
      "ajustar cantidad; distinguir `estado_es=SIN_LISTING`. No mezclar stock proveedor con stock FBA. "
      "NOTA: `Cantidad` proveedor puede ser enorme (p.ej. ref 11940 = 4.153.177); no agregar.")
    A("")
    # 7
    A("7. **Precio vacio / erroneo.** " + str(stats["n_precio_vacio"]) + " SKU con precio ES vacio; " + str(stats["n_precio_absurdo"]) + " 'claramente erroneo' "
      "(vacio/0/`>=9.999`; ejemplos `8229VC` 18.003,80, `8230VC` 14.402,00, `10052VC` 12.878,00 sin coste). "
      "PVP ES efectivo p5=8,95 / p50=19,95 / p95=544,36; max 18.003,80. "
      "**Impacto**: SKU sin vender o margen mal calculado; suppressed 18155 risk. "
      "**Arreglo**: poner precio normal valido (fixed_prices + regla pais); `enforce:price-bounds` mínimo=mitad precio mas bajo, nunca sobre B2B; "
      "`suppressedBelowMinFix`; revisar `anom_precio_absurdo_es`. No poner placeholder 9.999.")
    A("")
    # 8
    cz = stats["comp"]; cm = stats["comp_min"]
    A("8. **Por encima del mercado (muestra parcial `otros_vendedores_ES_2026-11-05.csv`, 26 filas; ANECDOTICO, no estadistico).** "
      "Comparables (tengo oferta + tercero + precios numericos): global **" + str(cz["encima"]) + "/" + str(cz["comparables"]) + " = " + str(cz["pct_encima"]) + " %** encima del precio mas bajo tercero, "
      "delta medio **EUR " + str(cz["delta_medio"]) + "**, delta total **EUR " + str(cz["delta_total"]) + "**, max **EUR " + str(cz["delta_max"]) + "**; "
      "solo-Minerales **" + str(cm["encima"]) + "/" + str(cm["comparables"]) + " = " + str(cm["pct_encima"]) + " %**, delta medio EUR " + str(cm["delta_medio"]) + ", total EUR " + str(cm["delta_total"]) + ". "
      "Cruce con nuestro PVP ES efectivo actual (no scan): " + str(stats["comp_vs_nuestro_encima"]) + "/" + str(stats["comp_vs_nuestro_n"]) + " encima, delta total EUR " + eur(stats["comp_vs_nuestro_delta"]) + ". "
      "SKU Minerales encima: `347VC` (9,99 vs 9,24, +0,75), `1884VC` (15,94 vs 9,99, +5,95), `1883VC` (14,94 vs 9,99, +4,95), `1294VC` (11,99 vs 9,94, +2,05). "
      "**Impacto** (muestra, no total): perder Buy Box / ventas vs tercero en " + str(cm["encima"]) + " SKU; **requiere escaneo completo** para cuantificar en euros. "
      "**Arreglo**: `scan-other-sellers`/`pricing` re-scan completo; bajar al `Precio mas bajo tercero` si margen>=20 %; `enforce-fbm-floor` (FBM>=1,05xFBA); suelo mitad precio mas bajo. No exceder margen minimo.")
    A("")
    # 9
    A("9. **Comision de Amazon: modelo 15 % referidos SUBESTIMA tarifas reales.** "
      "El repo YA tiene estimador: `backend/src/spapi/endpoints/productFees.ts` `getMyFeesEstimateForSKU`+`extractFeeBreakdown` (Product Fees API; referral+FBA+closing); "
      "`backend/src/modules/pricing/pricing.service.ts` `PricingService.getUnitMargin`/`getMarginsSnapshot` (margin=price-fees.total-landedCost; snapshot `margins:products`); "
      "coste `backend/src/lib/sellerboardCosts.ts` + `npm run build:costs-index`; ads `backend/src/modules/advertising/`. "
      "Este analisis es offline -> fallback 15 % referidos. Cruce read-only `margins_products.json` (snapshot repo, FBA ES, coste Sellerboard): "
      + str(stats["xcheck_n"]) + " SKU; total real Amazon medio **EUR " + (str(stats["xcheck_repo_total_mean"]) if stats.get("xcheck_repo_total_mean") is not None else "n/d") + "** vs comision 15 %. "
      "Con comision real + FBA + closing, `margen_pct_post_comision` real es MENOR; tras comision el % insuficiente sube (37,56 % vs 18,04 % en modelo 15 %). "
      "**Impacto**: margenes tras comision optimistas; margen <20 % bruto puede ser <0 real. "
      "**Arreglo**: calcular margen fino con `getUnitMargin`/Product Fees API por SKU; reservar buffer >= FBA+closing+storage+ads; usar `margins:products`.")
    A("")
    # 10
    A("10. **Tramo de precio: catalogo concentrado en 10-20 EUR y sin demanda.** "
      "Tramo por nº SKU = **" + stats["conc_sku"] + "** ; por unidades 2026 = **" + stats["conc_uni"] + "**. "
      "SKU por tramo: <10=" + str(stats["bandas"]["<10"]["skus"]) + ", 10-20=" + str(stats["bandas"]["10-20"]["skus"]) + ", 20-40=" + str(stats["bandas"]["20-40"]["skus"]) + ", >40=" + str(stats["bandas"][">40"]["skus"]) + ", sin_precio=" + str(stats["bandas"]["sin_precio"]["skus"]) + ". "
      "Unidades 2026 por tramo: <10=" + str(stats["bandas"]["<10"]["unidades"]) + ", 10-20=" + str(stats["bandas"]["10-20"]["unidades"]) + ", 20-40=" + str(stats["bandas"]["20-40"]["unidades"]) + ", >40=" + str(stats["bandas"][">40"]["unidades"]) + ". "
      "% insuficiente por tramo (clean): ver `resumen.md`. Mediana PVP ES 19,95. "
      "**Impacto**: muchos SKU en tramo con margen insuficiente y sin ventas; capital y esfuerzo en SKU no rentables. "
      "**Arreglo**: revisar tramo 10-20 EUR (mas SKU + mas ventas); subir precio a >=20 % margen o retirar/deslistar SKU sin ventas ni margen; consolidar. No agregar mas SKU en tramo saturado.")
    A("")
    A("---")
    A("Reproducir: `python3 analiza_precios.py` en esta carpeta. Detalle por SKU en `precios_margenes.csv`; percentiles/tramos/anomalias/discrepancias en `resumen.md`.")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")

if __name__ == "__main__":
    main()

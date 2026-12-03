#!/usr/bin/env python3
"""
Auditoría de fichas de producto de Cdiscount con contenido en español (SOLO LECTURA)
-------------------------------------------------------------------------------------
Descarga todas las fichas vía GET /products (cursor pagination) y clasifica el
idioma del título y la descripción con heurísticas de marcas españolas.

Escribe:
  - cdiscount_fichas_audit.json   -> dump completo (título + descripción + idioma)
  - cdiscount_fichas_espanol.csv  -> fichas con contenido en español (para revisar)

Uso:
  python3 audit_cdiscount_spanish.py            # descarga y clasifica
  python3 audit_cdiscount_spanish.py --report   # re-analiza el dump existente sin descargar
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import time
import warnings
from datetime import datetime

import requests
from urllib.parse import urlparse, parse_qs

warnings.filterwarnings("ignore")

from dotenv import load_dotenv  # noqa: E402

load_dotenv()
load_dotenv("backend/.env")

CLIENT_ID = os.getenv("CDISCOUNT_CLIENT_ID")
CLIENT_SECRET = os.getenv("CDISCOUNT_CLIENT_SECRET")
SELLER_ID = os.getenv("CDISCOUNT_SELLER_ID", "9891")
SALES_CHANNEL_ID = os.getenv("CDISCOUNT_SALES_CHANNEL_ID", "CDISFR")

TOKEN_URL = "https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token"
API_BASE = "https://api.octopia-io.net/seller/v2"

DUMP_FILE = "data/cdiscount_fichas_audit.json"

# --- Heurísticas de detección de español -----------------------------------
# Palabras y sufijos muy característicos del castellano que casi no aparecen
# en francés. Pesados para no disparar falsos positivos con nombres de producto.
ES_PATTERNS = [
    (r"\b(para|con|de los|de las|en el|en la|del|por)\b", 1),
    (r"\b(juego|juegos|set de|caja|cajas|pieza|piezas|unidad|unidades)\b", 2),
    (r"\b(colgante|pulsera|collar|anillo|aretes|pendientes)\b", 2),
    (r"\b(medida|medidas|tamaño|tamano|talla|color|colores|modelo)\b", 2),
    (r"\b(ideal|perfecto|perfecta|regalo|regalos|calidad|diseño|diseno)\b", 2),
    (r"\b(decoraci[oó]n|decorar|adorno|adornos)\b", 2),
    (r"\b(incluye|incluye\s+\d|con\s+\d+\s+piezas)\b", 2),
    (r"\b(bonito|bonita|hermoso|hermosa|elegante|especial|único|unica)\b", 2),
    (r"\b(día|dias|días|año|años|más|más)\b", 3),
    (r"\b(español|espanol)\b", 5),
    (r"\b(cristal|plateado|dorado|blanca|negra|roja|azul)\b", 1),
    (r"\b(piedra|piedras|cristales)\b", 1),
    (r"\b(adultos|niños|ninos|boda|fiesta)\b", 2),
    (r"\b(polvo|lavable|reutilizable|cepillo)\b", 2),
    (r"\b(se\s+puede|cada\s+una|todas|todos)\b", 2),
]

# Sustantivos de producto ES que NO existen en francés (comparación sin tildes).
# Detectan títulos cortos donde los patrones gramaticales no alcanzan.
#   "Lámpara de Mesa Base Cerámica 51,5 cm"   -> lampara+mesa+ceramica = ES
#   "Lampe de table pied en céramique 51 cm"  -> lampe+table+ceramique = FR
ES_WORDS = {
    "con", "unidades", "piezas", "medidas", "tamano", "altura", "ancho",
    "lampara", "lamparas", "mesa", "mesitas", "silla", "sillas", "estanteria",
    "estanterias", "cajonera", "cajoneras", "taburete", "taburetes", "percha",
    "perchas", "alfombra", "cortina", "cortinas", "cojin", "cojines", "manta",
    "mantas", "toalla", "toallas", "pareo", "pareos", "vaso", "vasos", "taza",
    "tazas", "jarra", "jarras", "bandeja", "bandejas", "jarron", "jarrones",
    "cuadro", "cuadros", "espejo", "espejos", "mueble", "muebles", "cesta",
    "cestas", "cesto", "cajon", "cajones", "madera", "hierro", "laton",
    "porcelana", "ceramica", "poliresina", "poliester", "vidrio", "barro",
    "tela", "algodon", "lino", "resina", "pintura", "colgante", "colgantes",
    "pendiente", "aretes", "arete", "pulsera", "pulseras", "collar", "collares",
    "anillo", "anillos", "joyeria", "bisuteria", "amuleto", "talisman", "ambar",
    "cuarzo", "turquesa", "onix", "obsidiana", "ojo", "selenita", "calcita",
    "pirita", "amatista", "fluorita", "azabache", "perlas", "concha", "caracola",
    "decoracion", "decorativo", "decorativa", "hogar", "regalo", "regalos",
    "perfecto", "perfecta", "bonito", "bonita", "preciosa", "precioso",
    "elegante", "diseno", "colorido", "tonos", "roja", "rojo", "azul", "verde",
    "negra", "negro", "blanca", "blanco", "morada", "dorada", "plateada",
    "multicolor", "transparente", "servilletero", "calzador", "pizarra",
    "pizarras", "tetera", "teteras", "florero", "portalapices", "cenicero",
    "campana", "candelabro", "candil", "portavelas", "velas", "cocina",
    "especiero", "salero", "pimentero", "mantel", "manteles", "servilleta",
    "cuberteria", "vinos", "botellero", "zapatero", "zapatillas", "calcetines",
    "ropa", "ninos", "boda", "comunion", "bautizo", "navidad", "fiesta",
    "disfraces", "movil", "moviles", "mosaico", "fuente", "fuentes", "sombrilla",
    "maceta", "macetas", "macetero", "flor", "flores", "mariposa", "mariposas",
    "estrella", "estrellas", "luna", "angel", "angeles", "arbol",
    "arboles", "bufalo", "elefante", "elefantes", "tortuga", "tortugas",
    "pinguino", "caballo", "caballos", "gato", "gatos", "perro", "perros",
    "unicornio", "dinosaurio", "estatua", "estatuas", "figura", "figuras",
    "muneco", "muneca", "plateado", "dorado",
    "paraguas", "zapatos", "bolsos", "bolso", "monedero", "monederos",
    "estuche", "estuches", "neceser", "tela", "funda", "fundas", "cantimplora",
    "botella", "botellas", "vasija", "tinaja", "barril", "baul", "cofre",
    "cofres", "armario", "armarios", "botiquin", "llavero", "llaveros",
    "imanes", "iman", "alfiler", "alfileres", "boligrafo", "boligrafos",
    "libreta", "libretas", "cuaderno", "cuadernos", "agenda", "agendas",
    "cojines", "biblia", "biblias", "virgen", "santo", "santos", "cruz",
    "cruces", "rosario", "rosarios", "agua", "vinos", "carbon", "lenas",
    "chimenea", "chimeneas", "estufa", "estufas", "cazuela", "cazuelas",
    "sarten", "sartenes", "olla", "ollas", "taza", "platillos", "platos",
    "copas", "servicio", "cucharas", "cuchara", "tenedor", "tenedores",
    "cuchillo", "cuchillos", "trapo", "trapos", "estropajo", "fregona",
    "escoba", "escobas", "cubos", "nevera", "neveras",
}

# Sustantivos de producto FR que NO existen en español (comparación sin tildes).
FR_WORDS = {
    "avec", "dans", "cette", "cet", "sont", "tres", "chaque", "egalement",
    "grace", "peut", "pour", "et", "des", "une", "les", "sur", "sous", "leur",
    "idealement", "cadeau", "decoration", "mural", "murale", "murales", "bois",
    "verre", "tissu", "ceramique", "resine", "meuble", "meubles", "cadre",
    "cadres", "horloge", "horloges", "figurine", "figurines", "bougie",
    "bougies", "coffret", "lampe", "lampes", "maison", "cuisine", "salle",
    "bain", "coton", "statuette", "sculpture", "sculptures", "statue",
    "statues", "chausse", "abat", "nappe", "nappes", "serviette", "menagere",
    "bougeoir", "chandelier", "candélabre", "cendrier", "ardoise", "theiere",
    "theieres", "vase", "crayons", "linge", "enfants", "enfant", "mariage",
    "bapteme", "noel", "fete", "deguisements", "parapluie", "parapluies",
    "coussin", "coussins", "plateau", "plateaux", "jeu", "lot", "ensemble",
    "piece", "pieces", "lampe", "guirlande", "guirlandes", "cache", "pot",
    "pots", "mug", "mugs", "tableau", "tableaux", "miroir", "miroirs",
    "etagere", "etagères", "commode", "commodes", "tabouret", "chaise",
    "chaises", "coffre", "coffres", "boite", "boites", "suspendu", "suspendue",
    "applat", "applique", "appliques", "colonne", "etagère", "lampe",
    "couleur", "couleurs", "dimension", "dimensions", "hauteur", "largeur",
    "profondeur", "materiau", "matiere", "fabriqué", "fabrique", "inclus",
    "comprend", "modele", "parfait", "parfaite", "qualite", "douce", "doux",
    "legere", "leichte", "bleu", "blanc", "vert", "rouge", "noir", "gris",
    "rose", "violet", "marron", "beige", "turquoise", "multicolore",
    "argenté", "argente", "doré", "dore", "acier",
    "veritable", "naturelle", "naturel", "artisanal", "artisanale", "bijou",
    "bijoux", "bracelet", "bracelets", "collier", "colliers", "bague",
    "bagues", "boucles", "oreilles", "pendentif", "pendentifs", "pierres",
    "pierre", "chakra", "chakras", "lithotherapie", "mineral", "mineraux",
    "bouddha", "bouddhas", "ange", "anges", "vierge", "marie", "croix",
    "chapelet", "chapelets", "arbre", "arbres", "fleur", "fleurs",
    "papillon", "papillons", "étoile", "etoile", "étoiles", "lune", "soleil",
    "hibou", "hiboux", "chouette", "chouettes", "elephant", "elephants",
    "tortue", "tortues", "pingouin", "pingouins", "cheval", "chevaux",
    "chat", "chats", "chien", "chiens", "licorne", "licornes", "dinosaure",
    "dinosaures", "mouton", "moutons", "lapin", "lapins", "ours", "panda",
    "renard", "renards", "loup", "loups", "ecureuil", "ecureuils",
    "flamant", "flamants", "dauphin", "dauphins", "requin", "requins",
    "baleine", "baleines", "sirene", "sirenes", "fee", "fees", "sorciere",
    "dragon", "dragons", "squelette", "squelettes", "crane", "cranes",
    "moulin", "moulins", "phare", "phares", "voilier", "voiliers",
    "boussole", "boussoles", "globe", "globes", "thermometre",
    "thermometres", "penderie", "trousse", "trousses", "portefeuille",
    "portefeuilles", "parapluie", "casquette", "casquettes", "chaussettes",
    "gants", "echarpe", "echarpes", "bonnet", "bonnets", "sac", "sacs",
    "poubelle", "poubelles", "seau", "seaux", "balai", "balais", "pelle",
    "pelles", "éponge", "eponge", "éponges", "tapis", "tapisseries",
    "rideau", "rideaux", "couverture", "couvertures", "drap", "draps",
    "oreiller", "oreillers", "traversin", "matelas", "couette",
    "couettes", "drap", "housses", "housse", "serviettes", "sousmain",
}

# Palabras francesas muy típicas (para confirmar que UNA ficha SÍ está en francés)
FR_PATTERNS = [
    r"\b(avec|pour|dans|cette|chacun|également|grâce|peut|très|est|sont)\b",
    r"\b(lot de|jeu de|ensemble de|couleur|taille|idéal|idéal pour|cadeau)\b",
    r"\b(décoration|bijou|collier|bracelet|bague|boucles d'oreilles|pierre)\b",
    r"\b(inclus|comprend|fabriqué|modèle|parfait|parfaite|qualité)\b",
    r"\b(é|è|ê|à|ç|œ)\b",
]


# --- Puntuación con léxico --------------------------------------------------

try:
    import unicodedata

    def _fold(text: str) -> str:
        """Minúsculas sin tildes para comparar vocabulario ES/FR."""
        return "".join(
            ch for ch in unicodedata.normalize("NFD", (text or "").lower())
            if unicodedata.category(ch) != "Mn"
        )

    def _tokens(text: str) -> list:
        return re.findall(r"[a-zà-ÿœæ]+", _fold(text))
except Exception:  # pragma: no cover
    def _fold(text):
        return (text or "").lower()

    def _tokens(text):
        return re.findall(r"[a-zà-ÿœæ]+", _fold(text))


def _word_score(text: str, lexicon: set, per_word: int = 3, max_words: int = 4) -> int:
    if not text:
        return 0
    hits = sum(1 for t in _tokens(text) if t in lexicon)
    return min(hits, max_words) * per_word


def es_score(text: str) -> int:
    """Puntuación de español: patrones gramaticales + léxico de producto."""
    if not text:
        return 0
    low = text.lower()
    score = _word_score(text, ES_WORDS)
    for pattern, weight in ES_PATTERNS:
        matches = re.findall(pattern, low)
        if matches:
            score += weight * min(len(matches), 4)
    return score


def fr_score(text: str) -> int:
    if not text:
        return 0
    low = text.lower()
    score = _word_score(text, FR_WORDS)
    for pattern in FR_PATTERNS:
        score += min(len(re.findall(pattern, low)), 4)
    return score


def classify(title: str, description: str) -> str:
    """Devuelve 'ES', 'FR', 'MIXTO' o 'NEUTRO' según las heurísticas."""
    t_score = es_score(title or "")
    d_score = es_score(description or "")
    t_fr = fr_score(title or "")
    d_fr = fr_score(description or "")
    es_total = t_score + max(0, d_score)  # la descripción puede tener todo en FR salvo alguna palabra
    fr_total = t_fr + d_fr
    if t_score >= 3 and t_fr == 0:
        return "ES"
    if t_score >= 2 and t_score > t_fr + 1:
        return "ES"
    if es_total >= 6 and es_total > fr_total:
        return "MIXTO" if fr_total >= 3 else "ES"
    if fr_total >= 2:
        return "FR"
    return "NEUTRO"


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


def next_cursor(link_header: str | None) -> str | None:
    if not link_header:
        return None
    for url_part, rel in re.findall(r'<([^>]+)>;\s*rel="([^"]+)"', link_header):
        if rel == "next":
            qs = parse_qs(urlparse(url_part).query)
            val = qs.get("Cursor") or qs.get("cursor")
            if val:
                return val[0]
    return None


def download_all() -> list:
    token = get_token()
    headers = get_headers(token)
    items, cursor, page = [], None, 1
    while True:
        params = {"limit": 50, "fields": "*"}
        if cursor:
            params["cursor"] = cursor
        res = requests.get(f"{API_BASE}/products", headers=headers, params=params, timeout=30)
        if res.status_code != 200:
            print(f"❌ HTTP {res.status_code} página {page}: {res.text[:200]}")
            break
        data = res.json()
        batch = data.get("items", [])
        if not batch:
            break
        items.extend(batch)
        print(f"  📥 descargadas: {len(items)} (página {page})", end="\r", flush=True)
        cursor = next_cursor(res.headers.get("Link"))
        if not cursor:
            break
        page += 1
        time.sleep(0.35)
    print()
    return items


def analyze(items: list) -> list:
    rows = []
    for it in items:
        title = it.get("label") or ""
        desc = it.get("description") or ""
        lang = it.get("language") or ""
        verdict = classify(title, desc)
        rows.append({
            "reference": it.get("reference"),
            "gtin": it.get("gtin"),
            "title": title,
            "es_score_title": es_score(title),
            "fr_score_title": fr_score(title),
            "verdict": verdict,
            "api_language": lang,
            "description_head": (desc[:300] + "…") if len(desc) > 300 else desc,
        })
    return rows


def write_csv(rows: list, path: str, verdicts=("ES", "MIXTO")):
    sel = [r for r in rows if r["verdict"] in verdicts]
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=["reference", "gtin", "verdict", "es_score_title", "fr_score_title",
                                          "api_language", "title", "description_head"])
        w.writeheader()
        w.writerows(sel)
    return sel


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", action="store_true", help="re-analiza el dump existente sin descargar")
    args = parser.parse_args()

    if args.report and os.path.exists(DUMP_FILE):
        with open(DUMP_FILE, "r", encoding="utf-8") as f:
            items = json.load(f)
        print(f"📂 Re-análisis del dump: {len(items)} fichas")
    else:
        print("🔍 Descargando todas las fichas de Cdiscount (read-only)…")
        items = download_all()
        with open(DUMP_FILE, "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, indent=1)
        print(f"💾 Dump guardado: {DUMP_FILE} ({len(items)} fichas)")

    rows = analyze(items)
    counts = {}
    for r in rows:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    print("\n📊 Clasificación:")
    for k in ("ES", "MIXTO", "FR", "NEUTRO"):
        print(f"   {k}: {counts.get(k, 0)}")

    sel = write_csv(rows, "cdiscount_fichas_espanol.csv")
    print(f"\n📝 CSV con españolas/mixtas: cdiscount_fichas_espanol.csv ({len(sel)} fichas)")
    print("\n🔎 Muestra (primeras 15):")
    for r in sel[:15]:
        print(f"  [{r['verdict']}] {r['reference']} es={r['es_score_title']} fr={r['fr_score_title']} :: {r['title'][:90]}")


if __name__ == "__main__":
    main()

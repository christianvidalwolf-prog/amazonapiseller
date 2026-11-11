import csv
import os

CATALOG_PATH = "catalogo_completo.csv"

def analyze_catalog():
    if not os.path.exists(CATALOG_PATH):
        print(f"❌ No se encontró {CATALOG_PATH}")
        return

    total_rows = 0
    active_rows = 0
    with_stock = 0
    with_ean = 0
    ready_for_cdiscount = []

    print("Analizando catálogo de productos...")
    with open(CATALOG_PATH, mode="r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f, delimiter="\t")
        
        for row in reader:
            total_rows += 1
            status = row.get("status", "").strip().lower()
            sku = row.get("seller-sku", "").strip()
            price_str = row.get("price", "").strip()
            qty_str = row.get("quantity", "").strip()
            ean = row.get("product-id", "").strip()
            title = row.get("item-name", "").strip()

            if status != "active":
                continue
            active_rows += 1

            try:
                price = float(price_str) if price_str else 0.0
            except ValueError:
                price = 0.0

            try:
                qty = int(qty_str) if qty_str else 0
            except ValueError:
                qty = 0

            if qty > 0:
                with_stock += 1

            # Comprobar si tiene EAN (longitud 8, 12, 13 o 14 dígitos numéricos)
            has_valid_ean = ean.isdigit() and len(ean) in [8, 12, 13, 14]
            if has_valid_ean:
                with_ean += 1

            if price > 0 and qty > 0 and has_valid_ean:
                ready_for_cdiscount.append({
                    "sku": sku,
                    "ean": ean,
                    "title": title,
                    "price": price,
                    "quantity": qty,
                    "asin": row.get("asin1", "").strip(),
                    "fulfillment": row.get("fulfillment-channel", "").strip()
                })

    print("=" * 60)
    print(" RESUMEN DEL CATÁLOGO PARA CDISCOUNT")
    print("=" * 60)
    print(f"Total productos en catálogo:       {total_rows}")
    print(f"Productos con estado 'Active':     {active_rows}")
    print(f"Activos con Stock > 0:            {with_stock}")
    print(f"Activos con EAN / GTIN válido:     {with_ean}")
    print(f" Listos para publicar en Cdiscount: {len(ready_for_cdiscount)}")
    print("=" * 60)

    if ready_for_cdiscount:
        print("\nEjemplo de los primeros 3 productos preparados:")
        for item in ready_for_cdiscount[:3]:
            print(f" - SKU: {item['sku']} | EAN: {item['ean']} | Precio: {item['price']}€ | Stock: {item['quantity']} | {item['title'][:50]}...")

    return ready_for_cdiscount

if __name__ == "__main__":
    analyze_catalog()

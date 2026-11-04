#!/usr/bin/env python3
"""Script para validar que los productos cumplen requisitos para Lightning Deals"""

import pandas as pd
import os

# Configuracion
INPUT_FILE = "lightning_deals_template.csv"
OUTPUT_FILE = "lightning_deals_validation_report.csv"

def validate_products():
    """Validar productos"""
    print("🔍 Validando productos para Lightning Deals...")
    print("=" * 60)

    # Cargar plantilla
    try:
        df = pd.read_csv(INPUT_FILE, encoding='utf-8-sig')
        print(f"✅ Cargados {len(df)} productos")
    except Exception as e:
        print(f"❌ Error cargando archivo: {e}")
        return

    # Requisitos
    requirements = {
        'Precio Original': lambda x: float(str(x).replace('€', '').replace(',', '.')) > 10,
        'Precio Oferta': lambda x: float(str(x).replace('€', '').replace(',', '.')) >= 10,
        'Stock Disponible': lambda x: int(str(x).replace('+', '')) >= 20
    }

    # Validar cada requisito
    validation_results = []
    all_passed = True

    for req_name, req_func in requirements.items():
        if req_name in df.columns:
            passed = df[req_name].apply(lambda x: req_func(x) if pd.notna(x) else False)
            passed_count = passed.sum()
            failed_count = len(df) - passed_count

            print(f"\n{req_name}:")
            print(f"   ✅ Cumplen: {passed_count}")
            print(f"   ❌ No cumplen: {failed_count}")

            if failed_count > 0:
                all_passed = False
                failed_products = df[~passed]
                for idx, row in failed_products.iterrows():
                    validation_results.append({
                        'SKU': row['SKU'],
                        'Problema': f"{req_name} no cumple",
                        'Valor': row[req_name],
                        'Requerimiento': req_name
                    })

    # Guardar reporte
    if validation_results:
        report_df = pd.DataFrame(validation_results)
        report_df.to_csv(OUTPUT_FILE, index=False, encoding='utf-8-sig')
        print(f"\n⚠️  {len(validation_results)} productos con problemas")
        print(f"   Reporte guardado: {OUTPUT_FILE}")
    else:
        print("\n✅ Todos los productos cumplen los requisitos!")

    return all_passed

if __name__ == "__main__":
    validate_products()
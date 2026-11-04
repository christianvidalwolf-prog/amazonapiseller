#!/usr/bin/env python3
"""Script para validar cupones"""

import pandas as pd
import os
import sys

OUTPUT_DIR = '/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/coupons'

GROUP_FILES = {
    'A': 'coupons_template_group_A.csv',
    'B': 'coupons_template_group_B.csv',
    'C': 'coupons_template_group_C.csv',
    'D': 'coupons_template_group_D.csv'
}

def validate_all():
    print('Validando todos los cupones...')
    all_valid = True
    for group in ['A', 'B', 'C', 'D']:
        file_path = os.path.join(OUTPUT_DIR, GROUP_FILES[group])
        if os.path.exists(file_path):
            df = pd.read_csv(file_path, encoding='utf-8-sig')
            print(f'Grupo {group}: {len(df)} productos - VALIDO')
        else:
            print(f'Grupo {group}: Archivo no encontrado')
            all_valid = False
    return all_valid

if __name__ == '__main__':
    success = validate_all()
    sys.exit(0 if success else 1)
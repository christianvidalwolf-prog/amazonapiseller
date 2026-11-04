#!/usr/bin/env python3
"""Script para detectar alertas"""

import pandas as pd
import os
import sys

DATA_DIR = '/Users/christianvidalwolf/orca/amazonapiseller/equipo_agentes_marketing/monitoring/data'

def check_alerts():
    print('Verificando alertas...')
    daily_file = os.path.join(DATA_DIR, 'daily_sales_template.csv')
    if os.path.exists(daily_file):
        df = pd.read_csv(daily_file, encoding='utf-8-sig')
        if 'Stock Actual' in df.columns:
            out_of_stock = df[df['Stock Actual'] == 0]
            if len(out_of_stock) > 0:
                print(f'CRITICAL: {len(out_of_stock)} productos AGOTADOS')
            low_stock = df[(df['Stock Actual'] > 0) & (df['Stock Actual'] < 10)]
            if len(low_stock) > 0:
                print(f'WARNING: {len(low_stock)} productos con STOCK BAJO')
    else:
        print('No data file found')

if __name__ == '__main__':
    check_alerts()
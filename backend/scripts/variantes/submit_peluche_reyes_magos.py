#!/usr/bin/env python3
import sys
sys.path.insert(0, '.')

# Cargar el script principal y ejecutar solo peluche_reyes_magos_dci en modo submit
from run_dci_families import process_family, S, spec

print("="*80)
print("ENVIANDO FAMILIA peluche_reyes_magos_dci A AMAZON")
print("="*80)

ok = process_family('peluche_reyes_magos_dci', 'submit')

print("\n" + "="*80)
if ok:
    print("✅ FAMILIA ENVIADA CORRECTAMENTE")
else:
    print("❌ HUBO ERRORES AL ENVIAR")
print("="*80)

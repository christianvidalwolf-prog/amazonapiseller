# ORCHESTRATION PLAN - PRODUCTOS DCI

## Objetivo
Crear familias de variantes para todos los productos DCI del proveedor Casa que no tengan familias en España, y replicar en Alemania, Italia y Francia.

## Estado Actual
- **Total productos DCI**: 2,517
- **Ya en familias (antes)**: 128
- **Nuevas familias creadas**: 241
- **Productos en nuevas familias**: 1,475
- **Productos sin agrupar**: 1,004 (requieren análisis manual o agrupar individualmente)

## Distribución por Tipología
| Tipología | Familias | Productos |
|-----------|---------|----------|
| Otros | 189 | 662 |
| Decoración | 8 | 500 |
| Peluche | 9 | 71 |
| Calcetín | 6 | 56 |
| Navidad | 10 | 41 |
| Juego | 4 | 15 |
| Sant Jordi | 1 | 2 |

## Marketplace IDs
- **ES (España)**: A1RKKUPIHCS9HS
- **DE (Alemania)**: A18N8K6M97FQD
- **IT (Italia)**: A11UF8HDU8F0ZH
- **FR (Francia)**: A13V1IB3VIYZZH

## Archivos Clave
1. `pilot_spec_dci.json` - Spec con todas las familias a procesar
2. `run_dci_batch.py` - Script para ejecutar familias por marketplace
3. `progress_dci_ES.json` - Progreso en España
4. `progress_dci_DE.json` - Progreso en Alemania
5. `progress_dci_IT.json` - Progreso en Italia
6. `progress_dci_FR.json` - Progreso en Francia

## Plan de Ejecución Secuencial

### Fase 1: Validación en España (ES)
```bash
# Validar primeras 10 familias en modo preview
python3 run_dci_batch.py A1RKKUPIHCS9HS preview

# Si todo va bien, enviar las primeras 5 familias a Amazon
python3 run_dci_batch.py A1RKKUPIHCS9HS submit

# Continuar con el siguiente lote (el script automáticamente salta las ya procesadas)
python3 run_dci_batch.py A1RKKUPIHCS9HS submit
```

### Fase 2: Replicación en Alemania (DE)
```bash
# Copiar spec a DE (se usa el mismo spec)
# Ejecutar en modo preview primero
python3 run_dci_batch.py A18N8K6M97FQD preview

# Luego enviar
python3 run_dci_batch.py A18N8K6M97FQD submit
```

### Fase 3: Replicación en Italia (IT)
```bash
python3 run_dci_batch.py A11UF8HDU8F0ZH preview
python3 run_dci_batch.py A11UF8HDU8F0ZH submit
```

### Fase 4: Replicación en Francia (FR)
```bash
python3 run_dci_batch.py A13V1IB3VIYZZH preview
python3 run_dci_batch.py A13V1IB3VIYZZH submit
```

## Product Types Usados
- `TEAPOT` - Teteras (4 familias, 39 productos)
- `LAMP` - Lámparas (2 familias, 40 productos)
- `SCULPTURE` - Peluches, figuras (13 familias, 89 productos)
- `SOCKS` - Calcetines (8 familias, 73 productos)
- `HOME_DECOR` - Decoración, Navidad (18 familias, 541 productos)
- `TOY` - Juegos (4 familias, 15 productos)
- `TRIVET` - Salvamanteles (2 familias, 4 productos)
- `STORAGE_RACK` - Especieros (1 familia, 12 productos)
- `OTHER` - Otros productos (189 familias, 662 productos)

## Políticas de Amazon Aplicadas
1. ✅ Productos con ASIN existente (error 8541) se excluyen
2. ✅ Se usa PATCH para productos existentes con productType diferente
3. ✅ Se usa PUT para nuevos productos
4. ✅ Atributos específicos por productType
5. ✅ power_plug_type = 'no_plug' para SCULPTURE
6. ✅ brand = 'ROCKING GIFTS' para todos
7. ✅ Tema de variación: SIZE_NAME/COLOR_NAME para la mayoría

## Próximos Pasos
1. Ejecutar validación en ES con las primeras 10 familias
2. Corregir errores de validación si los hay
3. Enviar familias a ES
4. Replicar en DE, IT, FR

## Notas Importantes
- El script `run_dci_batch.py` procesa familias en lotes de 5 (submit) o 10 (preview)
- El progreso se guarda automáticamente en `progress_dci_<MP>.json`
- Para reanudar después de una interrupción: `python3 run_dci_batch.py <MP> <mode>`
- El spec actual tiene 241 familias válidas con 1,475 productos únicos

#!/bin/bash
# Bucle de lotes de corrección ES→FR con ritmo ADAPTATIVO:
#  - lotes de 12 fichas (el pool de Cdiscount es una ventana móvil ~1 h compartida
#    con el cron horario de fichas nuevas; los QuotaExceeded se reintentan solos)
#  - si el lote sale con rechazos de cuota -> pausa larga (25 min)
#  - si sale limpio -> pausa corta (12 min)
#  - corta cuando no quedan pendientes ni reintentables
cd "/Users/christianvidalwolf/AMAZON AWS SP-API"
PYTHON="$PWD/.venv/bin/python"
for i in $(seq 1 120); do
  echo "=== LOTE $i $(date +%H:%M:%S) ==="
  OUT=$("$PYTHON" fix_cdiscount_spanish_fichas.py --limit 12 2>&1 | grep -v Warning)
  echo "$OUT"
  REFUSED=$(echo "$OUT" | grep -oE "Reintentables \(cuota\): [0-9]+" | grep -oE "[0-9]+$")
  REFUSED=${REFUSED:-0}
  LEFT=$("$PYTHON" - <<'PYEOF'
import json, warnings
warnings.filterwarnings("ignore")
import sys; sys.path.insert(0, ".")
from fix_cdiscount_spanish_fichas import select_fiches
items = json.load(open("data/cdiscount_fichas_audit.json", encoding="utf-8"))
skus = {((it.get("sellers") or [{}])[0].get("productReference")) for v, it in select_fiches(items)}
skus.discard(None)
p = json.load(open("data/cdiscount_fix_es_progress.json"))
print(len(skus - set(p["fixed_skus"]) - set(p["blocked_skus"])))
PYEOF
)
  echo "pendientes: $LEFT | reintentables (cuota): $REFUSED"
  if [ "$LEFT" -le 0 ] && [ "$REFUSED" -le 0 ]; then break; fi
  if [ "$REFUSED" -gt 0 ]; then
    echo "cuota agotada; pausa larga 25 min"; sleep 1500
  else
    sleep 1080
  fi
done
echo "BUCLE TERMINADO $(date)"

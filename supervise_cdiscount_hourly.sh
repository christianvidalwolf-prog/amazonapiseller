#!/bin/bash
set -u

BASE_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API"
LOG_DIR="/Users/christianvidalwolf/Stock/logs"
LOG_FILE="$LOG_DIR/cdiscount_supervisor.log"
UPLOAD_LABEL="com.christianvidalwolf.cdiscount.hourly"
UPLOAD_LOG="$LOG_DIR/cdiscount_hourly_creation.log"

mkdir -p "$LOG_DIR"
now=$(date +%s)
last_log=0
if [ -f "$UPLOAD_LOG" ]; then
  last_log=$(stat -f %m "$UPLOAD_LOG" 2>/dev/null || echo 0)
fi
age=$(( now - last_log ))

echo "[$(date)] Supervisor: age_log=${age}s" >> "$LOG_FILE"

# Si el agente de subida murió o lleva más de 75 minutos sin escribir, se
# reactiva. El propio lock del agente evita ejecuciones concurrentes.
if [ "$age" -gt 4500 ]; then
  echo "[$(date)] Supervisor: agente parado/obsoleto; reactivando $UPLOAD_LABEL" >> "$LOG_FILE"
  launchctl kickstart -k "gui/$(id -u)/$UPLOAD_LABEL" >> "$LOG_FILE" 2>&1 || true
fi

# Evidencia operativa para detectar que el objetivo sigue avanzando y no sólo
# que el proceso está vivo.
progress="$BASE_DIR/cdiscount_catalog_progress.json"
if [ -f "$progress" ]; then
  "$BASE_DIR/.venv/bin/python" - "$progress" >> "$LOG_FILE" 2>&1 <<'PY'
import json, sys
p = json.load(open(sys.argv[1], encoding="utf-8"))
print("Supervisor: integrados=%s bloqueados=%s pendientes=%s último_envío=%s" % (
    p.get("total_submitted", len(p.get("submitted_skus", []))),
    len(p.get("blocked_skus", {})),
    len(p.get("pending_packages", [])),
    p.get("last_product_submission_at"),
))
PY
fi

# Contraste horario con el estado autoritativo de Cdiscount. Limitamos a las
# cuatro páginas actuales para no convertir el supervisor en otro productor;
# si Cdiscount falla temporalmente, el worker seguirá teniendo prioridad.
(cd "$BASE_DIR" && "$BASE_DIR/.venv/bin/python" - >> "$LOG_FILE" 2>&1 <<'PY'
from cdiscount_client import CdiscountClient

try:
    offers = CdiscountClient().get_existing_offers(limit_pages=4)
    active = sum(1 for offer in offers.values() if str(offer.get("state", "")).upper() in {"ACTIVE", "ACTIVATED", "ONLINE"})
    print("Supervisor: ofertas_cdiscount=%d ofertas_activas=%d" % (len(offers), active))
except Exception as exc:
    print("Supervisor: no se pudo verificar ofertas Cdiscount: %s" % exc)
PY
) || true

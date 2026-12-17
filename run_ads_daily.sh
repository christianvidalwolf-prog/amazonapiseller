#!/bin/bash
# ==============================================================================
# Control diario de Amazon Ads (campañas profit-first "PF |", ES/DE/FR/IT) — 9:00
# launchd: ~/Library/LaunchAgents/com.christianvidalwolf.adsdaily.plist
#  1. Informes de Amazon Ads + stock/Buy Box (lunes: también márgenes)
#  2. Guardia de stock/Buy Box + regulador de ACoS por país (ads:daily)
#  3. Auditoría en 5 secciones (ads:audit)
#  Informe diario en PDF: informes-ads/AAAA-MM-DD.pdf · decisiones: informes-ads/decisiones.txt
# Todo en backend/data (ADS_STORE=file). Log: backend/data/logs/ads-daily.log
# launchd lo lanza vía scripts/run-from-main.sh desde el checkout ...-runner (sigue origin/main).
# ==============================================================================

export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
BASE_DIR="$(cd "$(dirname "$0")" && pwd)"
LOG_DIR="$BASE_DIR/backend/data/logs"
LOG_FILE="$LOG_DIR/ads-daily.log"
TODAY="$(date +%Y-%m-%d)"

mkdir -p "$LOG_DIR"
cd "$BASE_DIR/backend" || exit 1

notify() {
  osascript -e "display notification \"$1\" with title \"Amazon Ads\"" >/dev/null 2>&1 || true
}

{
  echo ""
  echo "======================================================================"
  echo "CONTROL DIARIO AMAZON ADS - $(date)"
  echo "======================================================================"
} >> "$LOG_FILE"

STEPS="reports,context,coverage"
if [ "$(date +%u)" = "1" ]; then STEPS="reports,margins,context,coverage"; fi

ADS_STORE=file ADS_SYNC_STEPS="$STEPS" ADS_SYNC_MAX_WAIT_MIN=60 npm run --silent ads:sync-reports >> "$LOG_FILE" 2>&1
SYNC_EXIT=$?

SQP_SYNC_EXIT=0
SQP_SYNC_COUNTRY=""
case "$(date +%u)" in
  1) SQP_SYNC_COUNTRY="ES" ;;
  2) SQP_SYNC_COUNTRY="DE" ;;
  3) SQP_SYNC_COUNTRY="FR" ;;
  4) SQP_SYNC_COUNTRY="IT" ;;
esac
if [ -n "$SQP_SYNC_COUNTRY" ]; then
  ADS_STORE=file ADS_SQP_SYNC_COUNTRY="$SQP_SYNC_COUNTRY" npm run --silent ads:sqp-sync >> "$LOG_FILE" 2>&1
  SQP_SYNC_EXIT=$?
fi

ADS_STORE=file npm run --silent ads:daily >> "$LOG_FILE" 2>&1
DAILY_EXIT=$?

# Optimizador de presupuesto: mueve dinero hacia las campañas con mejor ACoS (espec §14)
ADS_STORE=file ADS_APPLY=1 npm run --silent ads:optimizer >> "$LOG_FILE" 2>&1
OPTIMIZER_EXIT=$?

ADS_STORE=file ADS_APPLY=1 npm run --silent ads:sqp-watch >> "$LOG_FILE" 2>&1
WATCH_EXIT=$?

# Brand Analytics × Ads (espec §15, Fase C): recomendaciones por país; los viernes informe informes-ads/embudo-AAAA-MM-DD.pdf
ADS_STORE=file npm run --silent ads:funnel-insights >> "$LOG_FILE" 2>&1 || echo "[$(date)] aviso: ads:funnel-insights falló" >> "$LOG_FILE"

# Embudo Auto → Frase → Exacta (espec §15): agente autónomo — revisa subidas de 14 días, sube de nivel y negativiza en origen
ADS_STORE=file npm run --silent ads:funnel >> "$LOG_FILE" 2>&1 || echo "[$(date)] aviso: ads:funnel falló" >> "$LOG_FILE"

# Agente de listings: título + bullets de ROCKING GIFTS con Claude Code, revierte solo si empeora (espec §16)
ADS_STORE=file npm run --silent listings:copy-agent >> "$LOG_FILE" 2>&1 || echo "[$(date)] aviso: listings:copy-agent falló" >> "$LOG_FILE"

ADS_STORE=file npm run --silent ads:audit > /dev/null 2>> "$LOG_FILE"

if [ "$(date +%u)" = "5" ]; then
  ADS_STORE=file npm run --silent ads:weekly-exec >> "$LOG_FILE" 2>&1 || echo "[$(date)] aviso: ads:weekly-exec falló" >> "$LOG_FILE"
fi

PDF="$BASE_DIR/informes-ads/$TODAY.pdf"
if [ "$SYNC_EXIT" -ne 0 ] || [ "$SQP_SYNC_EXIT" -ne 0 ] || [ "$WATCH_EXIT" -ne 0 ] || [ "$DAILY_EXIT" -ne 0 ] || [ "$OPTIMIZER_EXIT" -ne 0 ]; then
  notify "Control diario con errores: revisa backend/data/logs/ads-daily.log"
elif tail -40 "$LOG_FILE" | grep -q "ALERTA_ACOS"; then
  notify "ACoS por encima del 25 % en algún país. Informe: informes-ads/$TODAY.pdf"
else
  notify "Informe diario listo: informes-ads/$TODAY.pdf"
fi
if tail -40 "$LOG_FILE" | grep -q "INFORME_30_DIAS_LISTO"; then
  notify "Informe de 30 días listo: informes-ads/informe-30-dias.pdf"
fi
[ -f "$PDF" ] || echo "[$(date)] aviso: no se generó el PDF $PDF" >> "$LOG_FILE"

echo "[$(date)] fin (sync=$SYNC_EXIT, sqp-sync=$SQP_SYNC_EXIT, sqp-watch=$WATCH_EXIT, daily=$DAILY_EXIT, optimizer=$OPTIMIZER_EXIT)" >> "$LOG_FILE"

#!/bin/bash
# ==============================================================================
# Descarga diaria de pedidos de Temu desde el Mac (00:30 y 06:30).
# launchd: ~/Library/LaunchAgents/com.christianvidalwolf.temusales.plist, vía
# scripts/run-from-main.sh desde el checkout ...-runner (sigue origin/main).
#
# GitHub Actions no puede leer Temu (NOT_IN_IP_WHITE_LIST: su IP cambia en cada
# ejecución), así que sync-snapshots.yml restaura ventas_temu_<año>.csv desde el
# respaldo Supabase external:sales:temu:<año>. Esta tarea mantiene ese respaldo al
# día desde la IP del Mac, que sí está en la lista blanca, antes de las ejecuciones
# nocturnas del workflow (1, 3, 5 y 7 h). Log: backend/data/logs/temu-sales.log
# ==============================================================================

export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
BASE_DIR="$(cd "$(dirname "$0")" && pwd)"
MAIN_DIR="/Users/christianvidalwolf/AMAZON AWS SP-API"
LOG_DIR="$BASE_DIR/backend/data/logs"
LOG_FILE="$LOG_DIR/temu-sales.log"
PYTHON="$MAIN_DIR/.venv/bin/python"
[ -x "$PYTHON" ] || PYTHON="$(command -v python3)"

mkdir -p "$LOG_DIR"
cd "$BASE_DIR" || exit 1
echo "[$(date '+%F %T')] 🔄 Sincronizando ventas de Temu..." >> "$LOG_FILE"
"$PYTHON" -c "import sync_external_sales as s; s.sync_temu()" >> "$LOG_FILE" 2>&1
CODE=$?
echo "[$(date '+%F %T')] fin (código $CODE)" >> "$LOG_FILE"
exit $CODE

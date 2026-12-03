#!/bin/bash
# Tandas de alta Trediser en Cdiscount (cuota ~25 fichas/hora). Reanudable.
cd "$(dirname "$0")" || exit 1
LOG="logs/trediser_run.log"
for i in 1 2 3 4 5 6 7 8; do
    echo "########## ciclo $i $(date) ##########" >> "$LOG"
    python3 trediser_batch.py --run --limit 25 >> "$LOG" 2>&1
    left=$(python3 trediser_batch.py --pending 2>/dev/null | sed -n 's/^pendientes: \([0-9]*\).*/\1/p')
    echo "pendientes tras ciclo $i: ${left:-?}" >> "$LOG"
    [ "${left:-1}" = "0" ] && break
    sleep 3300
done
echo "########## fin $(date) ##########" >> "$LOG"

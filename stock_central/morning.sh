#!/bin/bash

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
PYTHON=/usr/bin/python3
CENTRAL="$(cd "$(dirname "$0")" && pwd)"
export STOCK_MAILBOX="$(cat "$HOME/Library/Application Support/MarketplaceStock/mailbox")"
export STOCK_DATA_DIR="$HOME/Stock"
LOG_FILE="$STOCK_DATA_DIR/logs/cron_update.log"

cd "$STOCK_DATA_DIR" || exit 1
mkdir -p $STOCK_DATA_DIR/logs

echo "--- CRON JOB STARTED AT $(date) ---" >> "$LOG_FILE"

# 1. Download SellerBoard daily reports to USB SSD
echo "[$(date)] Downloading SellerBoard reports..." >> "$LOG_FILE"
$PYTHON $STOCK_DATA_DIR/download_sellerboard_reports.py >> "$LOG_FILE" 2>&1

# 2. Download DCASA via curl (Native, more robust)
echo "[$(date)] Downloading DCASA files with curl..." >> "$LOG_FILE"
bash $STOCK_DATA_DIR/download_dcasa_curl.sh >> "$LOG_FILE" 2>&1

# 2b. Import today's Minerales stock CSV from Gmail (arrives ~7:00; wait up to 60 min)
echo "[$(date)] Fetching Minerales stock email from Gmail..." >> "$LOG_FILE"
$PYTHON "$CENTRAL/fetch_minerales_email.py" --wait-minutes 60 >> "$LOG_FILE" 2>&1

# 2c. Add new gift-wrap rolls to stock_cero_skus.txt (a failure leaves the list as it was)
echo "[$(date)] Detecting new gift wrap rolls..." >> "$LOG_FILE"
$PYTHON "$CENTRAL/detect_gift_wrap.py" >> "$LOG_FILE" 2>&1

# 3. Run Python Update
if ! $PYTHON "$CENTRAL/auto_update_stock_fast.py" >> "$LOG_FILE" 2>&1; then
    echo "[$(date)] Amazon stock generation failed; stopping before publishing stale backups." >> "$LOG_FILE"
    exit 1
fi

# 4. Update FBA app data from today's SellerBoard snapshots
echo "[$(date)] Syncing FBA app data..." >> "$LOG_FILE"
$PYTHON $STOCK_DATA_DIR/sync_fba_report.py >> "$LOG_FILE" 2>&1

# 5. Update Web Stock Excel
echo "[$(date)] Updating Web Stock Excel..." >> "$LOG_FILE"
$PYTHON "$CENTRAL/update_web_stock.py" >> "$LOG_FILE" 2>&1

# 5b. Push Stock Web quantities to PrestaShop (www.vidalregals.com)
echo "[$(date)] Syncing stock to PrestaShop..." >> "$LOG_FILE"
if [ -s "$STOCK_DATA_DIR/Stock Web $(date +%Y%m%d).csv" ]; then
    $PYTHON "$CENTRAL/sync_prestashop_stock.py" >> "$LOG_FILE" 2>&1
else
    echo "Sin fichero web del día. Se omite PrestaShop." >> "$LOG_FILE"
fi

# 6. Update Cdiscount Stock Excel
echo "[$(date)] Updating Cdiscount Stock Excel..." >> "$LOG_FILE"
$PYTHON "$CENTRAL/update_cdisc_stock.py" >> "$LOG_FILE" 2>&1

# 7. Copy daily stock files to Dropbox
echo "[$(date)] Backing up stock files to Dropbox..." >> "$LOG_FILE"
$PYTHON "$CENTRAL/backup_stock_files.py" >> "$LOG_FILE" 2>&1

echo "--- CRON JOB FINISHED AT $(date) ---" >> "$LOG_FILE"

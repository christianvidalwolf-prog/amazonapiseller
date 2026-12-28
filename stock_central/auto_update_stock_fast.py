import os
import json
import csv
import time
import shutil
import glob
import re
import pandas as pd
from ftplib import FTP
import datetime
import subprocess
from amazon_stock_workbook import export_amazon_workbook
from forced_zero_stock import load_forced_zero_skus, is_forced_zero

# --- CONFIGURATION ---
from layout import ROOT
WORK_DIR = str(ROOT)
CATALOG_FILE = f"{WORK_DIR}/catalog_robust.json"
EXCEL_PRICES_FILE = f"{WORK_DIR}/excel_prices_final.json"
OUTPUT_FILE = f"{WORK_DIR}/STOCK AMZ.txt"
PRECIOS_FILE = f"{WORK_DIR}/precios ES.xlsx"
STOCK_TREDISER_FILE = f"{WORK_DIR}/STOCK TREDISER.xls"
SIGNES_SGI_FILE = f"{WORK_DIR}/signes_sgi_amazon.csv"
DCASA_DCI_FILE = f"{WORK_DIR}/dcasa_dci_amazon.csv"
TREDISER_MD_FILE = f"{WORK_DIR}/trediser_md_amazon.csv"
MINERALES_DCI_FILE = f"{WORK_DIR}/minerales_dci_amazon.csv"

from layout import STATE
with (STATE / "settings.json").open() as settings_file:
    settings = json.load(settings_file)
AMAZON_NEW_TEMPLATE_HEADERS = settings["AMAZON_NEW_TEMPLATE_HEADERS"]
SKUS_FORZAR_CERO = set(settings["SKUS_FORZAR_CERO"])
SKUS_ELIMINADOS = set(settings["SKUS_ELIMINADOS"])
PRECIOS_FIJOS = settings["PRECIOS_FIJOS"]
SKUS_MANUALES = set(settings["SKUS_MANUALES"])

VC_PRICE_THRESHOLD = 30.0


def apply_vc_price_increase(price):
    if price <= 0 or price >= VC_PRICE_THRESHOLD:
        return price
    new_price = price * 1.05
    whole = int(new_price)
    decimal = new_price - whole
    if decimal <= 0.50:
        rounded = whole + 0.95
    else:
        rounded = whole + 1.95
    return round(rounded, 2)


def to_num(val):
    if val is None or val == "":
        return 0
    try:
        if isinstance(val, (int, float)):
            return float(val)
        val_str = str(val).replace(",", ".")
        return float(val_str)
    except:
        return 0


def load_trediser_stocks(path):
    try:
        # Trediser now also sends a CSV export with a few preamble rows
        # (date / channel) before the Código and Unidades header.
        if str(path).lower().endswith(".csv"):
            import csv

            last_encoding_error = None
            for encoding in ("utf-8-sig", "latin-1"):
                try:
                    with open(path, "r", encoding=encoding, newline="") as source:
                        rows = list(csv.reader(source, delimiter=";"))
                    break
                except UnicodeDecodeError as exc:
                    last_encoding_error = exc
            else:
                raise last_encoding_error

            header_row = next(
                (idx for idx, row in enumerate(rows)
                 if any(cell.strip().lstrip("\ufeff") == "Código" for cell in row)
                 and any(cell.strip() == "Unidades" for cell in row)),
                None,
            )
            if header_row is None:
                raise KeyError("Could not locate 'Código'/'Unidades' columns in Trediser CSV")

            header = [cell.strip().lstrip("\ufeff") for cell in rows[header_row]]
            code_col = header.index("Código")
            stock_col = header.index("Unidades")
            stocks = {}
            for row in rows[header_row + 1:]:
                if len(row) <= max(code_col, stock_col):
                    continue
                code = row[code_col].strip()
                if not code:
                    continue
                if code.endswith(".0") and code[:-2].isdigit():
                    code = code[:-2]
                # CSV exports can include page/footer rows under the table.
                if not code.isdigit():
                    continue
                try:
                    stock = float(row[stock_col].strip().replace(",", ".") or "0")
                except ValueError as exc:
                    raise ValueError(f"Invalid Trediser stock for code {code}: {row[stock_col]!r}") from exc
                stocks[code] = stock
            if not stocks:
                raise ValueError("Trediser CSV contains no stock rows")
            return stocks

        df_t = pd.read_excel(path)
        if "Código" in df_t.columns:
            df_t = df_t.dropna(subset=["Código"])
            stocks = {}
            stock_column = "Unnamed: 3" if "Unnamed: 3" in df_t.columns else df_t.columns[-1]
            for _, row in df_t.iterrows():
                code = str(row["Código"]).strip().replace(".0", "")
                if not code:
                    continue
                stocks[code] = to_num(row[stock_column])
            return stocks

        raw_df = pd.read_excel(path, header=None)
        code_col = None
        stock_col = None
        data_start = 0

        for idx, row in raw_df.iterrows():
            for col_idx, value in enumerate(row.tolist()):
                value_str = str(value).strip() if pd.notna(value) else ""
                if value_str == "Código" and code_col is None:
                    code_col = col_idx
                    data_start = max(data_start, idx + 1)
                elif value_str == "Unidades" and stock_col is None:
                    stock_col = col_idx
                    data_start = max(data_start, idx + 1)

        if code_col is None or stock_col is None:
            raise KeyError("Could not locate 'Código'/'Unidades' columns in Trediser file")

        stocks = {}
        for _, row in raw_df.iloc[data_start:].iterrows():
            code_val = row.iloc[code_col]
            if pd.isna(code_val):
                continue
            code = str(code_val).strip().replace(".0", "")
            if not code or code.lower() == "código":
                continue
            stocks[code] = to_num(row.iloc[stock_col])

        return stocks
    except Exception:
        raise


def download_files():
    providers = settings["providers"]
    paths = {}

    # DCASA
    MIN_DCASA_ROWS = 1000

    # Check if we already have today's file (downloaded by curl)
    today_str = datetime.datetime.now().strftime("%Y%m%d")
    local = sorted(
        [
            f
            for f in os.listdir(WORK_DIR)
            if f.startswith("DataWeb") and f.endswith(".csv")
        ]
    )

    if local and today_str in local[-1]:
        print(
            f"DCASA file for today ({local[-1]}) already exists. Skipping FTP download."
        )
        paths["dcasa"] = f"{WORK_DIR}/{local[-1]}"
    else:
        for attempt in range(1, 3):
            try:
                print(f"Downloading DCASA from FTP (attempt {attempt}/2)...")
                ftp = FTP(providers["dcasa"]["host"], timeout=10)
                ftp.set_pasv(True)
                ftp.login(
                    user=providers["dcasa"]["user"], passwd=providers["dcasa"]["pass"]
                )
                files = ftp.nlst()
                dfiles = sorted(
                    [f for f in files if f.startswith("DataWeb") and f.endswith(".csv")]
                )
                if dfiles:
                    path = f"{WORK_DIR}/{dfiles[-1]}"
                    # If local file already exists and is the same name, skip if you want,
                    # but let's re-download to be sure it's complete if it wasn't today's.
                    with open(path, "wb") as fp:
                        ftp.retrbinary(f"RETR {dfiles[-1]}", fp.write)
                    with open(path, encoding="latin-1") as chk:
                        row_count = sum(1 for _ in chk) - 1
                    if row_count < MIN_DCASA_ROWS:
                        print(
                            f"WARNING: DCASA file has only {row_count} rows (expected >{MIN_DCASA_ROWS})."
                        )
                    else:
                        paths["dcasa"] = path
                ftp.quit()
                break  # success
            except Exception as e:
                print(f"WARNING: FTP attempt {attempt} failed ({e}).")
                if attempt < 2:
                    wait_time = 5
                    print(f"Waiting {wait_time}s before next attempt...")
                    time.sleep(wait_time)
        local = sorted(
            [
                f
                for f in os.listdir(WORK_DIR)
                if f.startswith("DataWeb") and f.endswith(".csv")
            ]
        )
        # Skip files with < MIN_DCASA_ROWS rows
        for fname in reversed(local):
            fpath = f"{WORK_DIR}/{fname}"
            with open(fpath, encoding="latin-1") as chk:
                rc = sum(1 for _ in chk) - 1
            if rc >= MIN_DCASA_ROWS:
                paths["dcasa"] = fpath
                break

    if "dcasa" in paths:
        print(f"Using DCASA file: {os.path.basename(paths['dcasa'])}")

    # MINA & SIGNES
    mina_tmp = f"{WORK_DIR}/minerales_feed_tmp.xml"
    mina_target = f"{WORK_DIR}/minerales_feed.xml"

    # Check for manual Minerales file first
    try:
        from update_minerales_feed import find_latest_manual_file, convert_manual_csv_to_feed
        manual_mina = find_latest_manual_file()
        if manual_mina and os.path.exists(manual_mina):
            print(f"Processing manual Minerales file: {manual_mina}")
            if convert_manual_csv_to_feed(manual_mina, mina_target):
                print(f"Successfully updated {mina_target} from manual file")
    except Exception as e:
        print(f"Notice: manual Minerales check error: {e}")

    subprocess.run(
        [
            "curl",
            "-f",
            "-L",
            providers["mina"]["url"],
            "-o",
            mina_tmp,
        ],
        capture_output=True,
    )
    if os.path.exists(mina_tmp) and os.path.getsize(mina_tmp) > 1000:
        with open(mina_tmp, "r", encoding="latin1", errors="ignore") as f:
            first_chunk = f.read(500).lower()
        if "<!doctype html" not in first_chunk and "<html" not in first_chunk:
            shutil.move(mina_tmp, mina_target)
            print("Successfully updated minerales_feed.xml from URL")
        else:
            print("Downloaded minerales file is HTML error, keeping existing minerales_feed.xml")
            try:
                os.remove(mina_tmp)
            except OSError:
                pass
    else:
        if os.path.exists(mina_tmp):
            try:
                os.remove(mina_tmp)
            except OSError:
                pass
        print("Download of minerales feed failed or returned error, keeping existing/manual minerales_feed.xml")
    paths["mina"] = mina_target

    signes_tmp = f"{WORK_DIR}/signes_stock_tmp.csv"
    signes_target = f"{WORK_DIR}/signes_stock.csv"
    subprocess.run(
        [
            "curl",
            "-f",
            "-L",
            providers["signes"]["url"],
            "-o",
            signes_tmp,
        ],
        capture_output=True,
    )
    if os.path.exists(signes_tmp) and os.path.getsize(signes_tmp) > 1000:
        shutil.move(signes_tmp, signes_target)
    elif os.path.exists(signes_tmp):
        try:
            os.remove(signes_tmp)
        except OSError:
            pass
    paths["signes"] = signes_target

    return paths


def load_minerales_dci_prices(path):
    """Load approved Minerales DCI/VCI listings with their Amazon sale price."""
    prices = {}
    if not os.path.exists(path):
        return prices
    with open(path, newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != ["sku", "price"]:
            raise ValueError("Minerales DCI/VCI catalog requires sku,price headers")
        for row in reader:
            sku = row["sku"].strip()
            price = float(row["price"])
            if not ((sku.endswith("DCI") or sku.endswith("VCI")) and sku[:-3].isdigit()):
                raise ValueError(f"Invalid Minerales DCI/VCI SKU: {sku}")
            if not 0 < price < float("inf") or sku in prices:
                raise ValueError(f"Invalid price or duplicate Minerales SKU: {sku}")
            prices[sku] = price
    return prices


def load_dcasa_dci_prices(path):
    """Load the approved Dcasa DCI listings with the price already live on Amazon."""
    prices = {}
    if not os.path.exists(path):
        return prices
    with open(path, newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != ["sku", "price"]:
            raise ValueError("DCI catalog requires sku,price headers")
        for row in reader:
            sku = row["sku"].strip()
            price = float(row["price"])
            is_standard_dci = sku.endswith("DCI") and sku[:-3].isdigit()
            is_approved_adci = sku == "2827220-ADCI"
            if not (is_standard_dci or is_approved_adci):
                raise ValueError(f"Invalid Dcasa DCI SKU: {sku}")
            if not 0 < price < float("inf") or sku in prices:
                raise ValueError(f"Invalid price or duplicate DCI SKU: {sku}")
            prices[sku] = price
    return prices


def load_signes_sgi_prices(path):
    """Load the approved SGI listings, preserving their full Amazon SKUs."""
    prices = {}
    with open(path, newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != ["sku", "price"]:
            raise ValueError("SGI catalog requires sku,price headers")
        for row in reader:
            sku = row["sku"].strip()
            price = float(row["price"])
            if not sku.endswith("SGI") or not sku[:-3].isdigit():
                raise ValueError(f"Invalid Signes SGI SKU: {sku}")
            if not 0 < price < float("inf") or sku in prices:
                raise ValueError(f"Invalid price or duplicate SGI SKU: {sku}")
            prices[sku] = price
    if not prices:
        raise ValueError("SGI catalog is empty")
    return prices


TREDISER_MD_SUFFIXES = ("MDCAR", "MD")


def split_trediser_md_sku(sku):
    """Return (suffix, numeric trEDISER code) for an approved MD/MDCAR SKU."""
    for suffix in TREDISER_MD_SUFFIXES:
        prefix = sku[: -len(suffix)]
        if sku.endswith(suffix) and prefix.isdigit():
            return suffix, prefix
    return None, None


def load_trediser_md_prices(path):
    """Load the approved trEDISER listings with the price already live on Amazon."""
    prices = {}
    if not os.path.exists(path):
        return prices
    with open(path, newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != ["sku", "price"]:
            raise ValueError("MD catalog requires sku,price headers")
        for row in reader:
            sku = row["sku"].strip()
            price = float(row["price"].strip().replace(",", "."))
            if split_trediser_md_sku(sku)[0] is None:
                raise ValueError(f"Invalid trEDISER MD SKU: {sku}")
            if not 0 < price < float("inf") or sku in prices:
                raise ValueError(f"Invalid price or duplicate MD SKU: {sku}")
            prices[sku] = price
    if not prices:
        raise ValueError("MD catalog is empty")
    return prices


def run_fast_update(paths=None):
    print(f"--- Fast Stock Update @ {datetime.datetime.now()} ---")

    if not os.path.exists(CATALOG_FILE) or not os.path.exists(EXCEL_PRICES_FILE):
        raise FileNotFoundError("JSON files missing. Run extract_full.py first.")

    with open(CATALOG_FILE, "r") as f:
        catalog = json.load(f)
    with open(EXCEL_PRICES_FILE, "r") as f:
        excel_prices = json.load(f)
    print(f"Loaded {len(catalog)} SKUs mapping.")

    # User-approved listings from NOVEDADES AMZ SG.xlsx. SGI is the Amazon
    # suffix; SG is only the internal supplier key. Match the numeric feed ID.
    sgi_prices = load_signes_sgi_prices(SIGNES_SGI_FILE)
    catalog = [entry for entry in catalog if entry["sku"] not in sgi_prices]
    catalog.extend(
        {"sku": sku, "provider": "SG", "id": sku[:-3]}
        for sku in sgi_prices
    )
    print(f"Loaded {len(sgi_prices)} approved Signes SGI listings.")

    # Approved Dcasa listings created with the DCI suffix. Stock comes from the
    # DataWeb feed (numeric CODIGO); price is the one already live on Amazon.
    dci_prices = load_dcasa_dci_prices(DCASA_DCI_FILE)
    catalog = [entry for entry in catalog if entry["sku"] not in dci_prices]
    catalog.extend(
        {
            "sku": sku,
            "provider": "DC",
            "id": "2827220" if sku == "2827220-ADCI" else sku[:-3],
        }
        for sku in dci_prices
    )
    print(f"Loaded {len(dci_prices)} approved Dcasa DCI listings.")

    # Approved trEDISER listings created with the MD/MDCAR suffix. Stock comes
    # from STOCK TREDISER.xls (numeric code); price is the approved Amazon price.
    md_prices = load_trediser_md_prices(TREDISER_MD_FILE)
    if md_prices:
        catalog = [entry for entry in catalog if entry["sku"] not in md_prices]
        catalog.extend(
            {"sku": sku, "provider": "MD", "id": split_trediser_md_sku(sku)[1]}
            for sku in md_prices
        )
        print(f"Loaded {len(md_prices)} approved trEDISER MD listings.")

    vc_dci_prices = (
        load_minerales_dci_prices(MINERALES_DCI_FILE)
        if os.path.exists(MINERALES_DCI_FILE)
        else {}
    )
    if vc_dci_prices:
        print(f"Loaded {len(vc_dci_prices)} approved Minerales DCI/VCI prices.")

    # Load Base Stocks for MD (from STOCK ES)
    BASE_STOCKS_FILE = f"{WORK_DIR}/base_stocks.json"
    base_stocks = {}
    if os.path.exists(BASE_STOCKS_FILE):
        with open(BASE_STOCKS_FILE, "r") as f:
            base_stocks = json.load(f)
        print(f"Loaded {len(base_stocks)} base stocks.")

    # Load trEDISER Stocks (MD) from Excel
    trediser_stocks = {}
    if os.path.exists(STOCK_TREDISER_FILE):
        print(f"Loading trEDISER stocks from {STOCK_TREDISER_FILE}...")
        try:
            trediser_stocks = load_trediser_stocks(STOCK_TREDISER_FILE)
            print(f"Loaded {len(trediser_stocks)} trEDISER stocks.")
        except Exception as e:
            print(f"Error loading trEDISER Excel: {e}")

    # Load Prices from precios ES.xlsx
    print(f"Loading prices from {PRECIOS_FILE}...")
    try:
        df_p = pd.read_excel(PRECIOS_FILE)
        # Ensure SKU is string and strip whitespace
        df_p["sku"] = df_p["sku"].astype(str).str.strip()
        # Clean price: convert to string, replace comma, then to numeric
        df_p["price_clean"] = (
            df_p["price"].astype(str).str.replace(",", ".").str.strip()
        )
        df_p["price_num"] = pd.to_numeric(df_p["price_clean"], errors="coerce").fillna(
            0
        )
        prices_map = df_p.set_index("sku")["price_num"].to_dict()
        print(f"Loaded {len(prices_map)} prices.")
    except Exception as e:
        print(f"Error loading prices from Excel: {e}")
        prices_map = {}

    if paths is None:
        paths = download_files()
    data = {}

    # Load Feeds
    if "dcasa" in paths:
        try:
            df = pd.read_csv(
                paths["dcasa"], sep=";", encoding="latin-1", on_bad_lines="skip"
            )
            df.columns = [c.strip() for c in df.columns]
            df["id_str"] = df["CODIGO"].astype(str).str.replace(".0", "", regex=False)
            data["DC"] = df.set_index("id_str")
        except:
            pass
    if "mina" in paths:
        try:
            df = pd.read_csv(
                paths["mina"],
                sep="|",
                encoding="utf-8",
                header=None,
                on_bad_lines="skip",
            )
            df[0] = df[0].astype(str).str.replace(".0", "", regex=False)
            data["VC"] = df.set_index(0)
        except:
            pass
    if "signes" in paths:
        try:
            df = pd.read_csv(
                paths["signes"],
                sep=";",
                encoding="latin-1",
                header=None,
                on_bad_lines="skip",
            )
            df[0] = (
                df[0]
                .astype(str)
                .str.replace("SG-", "")
                .str.strip()
                .str.replace(".0", "", regex=False)
            )
            data["SG"] = df.set_index(0)
        except:
            pass

    # Load Nuevos SG1
    NUEVOS_SG1_FILE = f"{WORK_DIR}/Nuevos SG1.xlsx"
    nuevos_sg1_data = []
    if os.path.exists(NUEVOS_SG1_FILE):
        print(f"Loading new SG SKUs from {NUEVOS_SG1_FILE}...")
        try:
            df_n = pd.read_excel(NUEVOS_SG1_FILE)
            if "item_sku" not in df_n.columns and not df_n.empty:
                df_n.columns = df_n.iloc[0]
                df_n = df_n[1:]

            # Filter for SGRI
            sg_new = df_n[df_n["item_sku"].astype(str).str.endswith("SGRI")]
            for _, row in sg_new.iterrows():
                sku = str(row["item_sku"]).strip()
                price = to_num(row["standard_price"])
                # Product number is the SKU without 'SGRI'
                prod_num = sku[:-4] if sku.endswith("SGRI") else sku
                nuevos_sg1_data.append(
                    {"sku": sku, "price": price, "prod_num": prod_num}
                )
            print(f"Loaded {len(nuevos_sg1_data)} new SG SKUs.")
        except Exception as e:
            print(f"Error loading Nuevos SG1: {e}")

    sources = {}
    output_rows = [list(h) for h in AMAZON_NEW_TEMPLATE_HEADERS]

    print("Calculating updates...")
    seen_skus = set()
    forzar_set = tuple(str(s).upper().strip() for s in SKUS_FORZAR_CERO)
    for entry in catalog:
        sku = entry["sku"]
        if sku in seen_skus:
            continue
        seen_skus.add(sku)

        if sku in SKUS_ELIMINADOS:
            continue

        provider = entry["provider"]
        if provider == "Unknown" and (sku.endswith("MD") or "MDRG" in sku or "MDFBA" in sku):
            provider = "MD"
        l_id = entry["id"]

        if sku in SKUS_MANUALES and provider != "MD":
            continue

        sheet_map = {
            "VC": "INICIOVC",
            "DC": "DcasaWeb",
            "SG": "Signes",
            "MD": "Madelcar",
        }
        sheet_name = sheet_map.get(provider)

        # Prepare IDs and secondary info
        lookup_id = l_id.replace(".0", "")
        provider_info = excel_prices.get(sheet_name, {}).get(l_id, {})
        divisor = (
            provider_info.get("divisor", 1.0)
            if isinstance(provider_info, dict)
            else 1.0
        )

        # FINAL PRICE: Always from precios ES.xlsx, ensuring it's a number
        final_price = to_num(prices_map.get(sku, 0))

        # Fixed Price Override
        if sku in PRECIOS_FIJOS:
            final_price = PRECIOS_FIJOS[sku]

        if sku in sgi_prices:
            final_price = sgi_prices[sku]

        # Apply 5% increase + rounding to .95 for VC SKUs with price < 30
        if (
            sku not in PRECIOS_FIJOS
            and sku.endswith("VC")
            and final_price > 0
            and final_price < VC_PRICE_THRESHOLD
        ):
            final_price = apply_vc_price_increase(final_price)

        if sku in dci_prices:
            final_price = dci_prices[sku]

        # Apply 5% increase + round so 2nd decimal is 5 for DC providers
        if (
            sku not in PRECIOS_FIJOS
            and sku not in dci_prices
            and provider == "DC"
            and final_price > 0
        ):
            final_price = final_price * 1.05
            final_price = round(int(final_price * 10) / 10.0 + 0.05, 2)

        if sku in md_prices:
            final_price = md_prices[sku]

        if sku in vc_dci_prices:
            final_price = vc_dci_prices[sku]

        # If not found in precios ES, use a default or 0 (User said prices ARE in that file)
        final_stock = 0

        try:
            if provider == "VC" and "VC" in data and lookup_id in data["VC"].index:
                row = data["VC"].loc[lookup_id]
                if isinstance(row, pd.DataFrame):
                    row = row.iloc[0]
                raw_stock = to_num(row[7])
                if lookup_id == "2162" and raw_stock == 91:
                    final_stock = 0
                elif sku in {"5326VC", "5971VC", "4532VC", "5967VC", "7069VCI"}:
                    final_stock = 0
                elif raw_stock >= 5:
                    # Tope de cantidad publicada: el stock del proveedor no es el nuestro
                    # (auditoría Minerales 2026-11-27: había SKU publicando 4,9 M de uds).
                    final_stock = min(raw_stock, 999)
                else:
                    final_stock = 0

            elif provider == "DC" and "DC" in data and lookup_id in data["DC"].index:
                row = data["DC"].loc[lookup_id]
                if isinstance(row, pd.DataFrame):
                    row = row.iloc[0]
                s_raw, p_cost = to_num(row["STOCK_DISPONIBLE"]), to_num(row["Tarifa A"])
                # Stock filter for DC (using divisor from excel_prices_final if needed for the stock threshold)
                if sku == "21821253DCI":
                    # Publicar unidades reales incluso por debajo del umbral DCasa.
                    final_stock = int(s_raw) if s_raw > 0 else 0
                elif s_raw > 3 and (s_raw >= 5 or (p_cost * divisor) >= 20):
                    final_stock = 99 if s_raw > 1 else (1 if s_raw == 1 else 0)
                else:
                    final_stock = 0

            elif provider == "SG" and "SG" in data and lookup_id in data["SG"].index:
                row = data["SG"].loc[lookup_id]
                if isinstance(row, pd.DataFrame):
                    row = row.iloc[0]
                s_raw = to_num(row[2])
                # Stock filter for SG
                if s_raw > 3:
                    # Filter '83627' and '40950SGI' (User request)
                    if "83627" in sku or sku == "40950SGI":
                        final_stock = 0
                    else:
                        p_cost = to_num(row[3])
                        if s_raw >= 20 or p_cost >= 20:
                            final_stock = s_raw
                        else:
                            final_stock = 0
                else:
                    final_stock = 0

            elif provider == "MD":
                # Priority 1: STOCK TREDISER.xls (using numeric ID)
                # Priority 2: base_stocks.json (using full SKU)
                if (
                    sku == "43029MD"
                    and os.path.exists(STOCK_TREDISER_FILE)
                    and os.path.getmtime(STOCK_TREDISER_FILE) <= 1795422084
                ):
                    final_stock = 0
                elif l_id in trediser_stocks:
                    final_stock = trediser_stocks[l_id]
                else:
                    final_stock = 0

        except:
            pass

        # Force stock=0 for SKUs in SKUS_FORZAR_CERO (any provider)
        clean_sku_upper = str(sku).upper().strip()

        if (
            clean_sku_upper in forzar_set
            or clean_sku_upper.startswith(forzar_set)
            or (provider == "VC" and lookup_id in {"4085", "5324", "2598"})
        ):
            final_stock = 0

        # Final Safety Check
        if final_price <= 0:
            final_price = 0

        # Min/Max (Col C, D)
        min_p_val = round(final_price / 2, 2) if final_price > 0 else 0
        max_p_val = round(final_price * 2, 2) if final_price > 0 else 0

        # Format prices with COMMA as decimal separator for Amazon ES
        final_price_str = (
            f"{final_price:g}".replace(".", ",") if final_price > 0 else "0"
        )
        min_p_str = f"{min_p_val:g}".replace(".", ",") if min_p_val > 0 else ""
        max_p_str = f"{max_p_val:g}".replace(".", ",") if max_p_val > 0 else ""

        row_32 = [""] * 32
        row_32[0] = sku
        row_32[1] = "Logística por parte del vendedor (predeterminado)"
        row_32[2] = str(int(final_stock))
        row_32[6] = final_price_str
        row_32[8] = min_p_str
        row_32[9] = max_p_str
        sources[sku] = [provider, lookup_id]
        output_rows.append(row_32)

    # Process Nuevos SG1 items that were not in catalog
    print("Processing items from Nuevos SG1...")
    for item in nuevos_sg1_data:
        sku = item["sku"]
        if sku in seen_skus:
            continue
        seen_skus.add(sku)

        if sku in SKUS_ELIMINADOS:
            continue

        if sku in SKUS_MANUALES:
            continue

        final_price = PRECIOS_FIJOS.get(sku, item["price"])
        prod_num = item["prod_num"]
        final_stock = 0

        try:
            if "SG" in data and prod_num in data["SG"].index:
                row = data["SG"].loc[prod_num]
                if isinstance(row, pd.DataFrame):
                    row = row.iloc[0]
                s_raw = to_num(row[2])
                p_cost = to_num(row[3])
                # Stock filter for SG
                if s_raw > 3:
                    if s_raw >= 20 or p_cost >= 20:
                        final_stock = s_raw
                    else:
                        final_stock = 0
                else:
                    final_stock = 0
        except:
            pass

        # Min/Max (Col C, D)
        min_p_val = round(final_price / 2, 2) if final_price > 0 else 0
        max_p_val = round(final_price * 2, 2) if final_price > 0 else 0

        # Format prices with COMMA
        final_price_str = (
            f"{final_price:g}".replace(".", ",") if final_price > 0 else "0"
        )
        min_p_str = f"{min_p_val:g}".replace(".", ",") if min_p_val > 0 else ""
        max_p_str = f"{max_p_val:g}".replace(".", ",") if max_p_val > 0 else ""

        row_32 = [""] * 32
        row_32[0] = sku
        row_32[1] = "Logística por parte del vendedor (predeterminado)"
        row_32[2] = str(int(final_stock))
        row_32[6] = final_price_str
        row_32[8] = min_p_str
        row_32[9] = max_p_str
        sources[sku] = ["SG", str(prod_num)]
        output_rows.append(row_32)

    # Stock 0 permanente (stock_cero_skus.txt) sobre todas las filas, sea cual sea su origen.
    forced_zero = load_forced_zero_skus()
    output_rows = [
        row[:2] + ["0"] + row[3:] if is_forced_zero(row[0], forced_zero) else row
        for row in output_rows
    ]
    print(f"Forced zero stock: {sum(1 for r in output_rows if is_forced_zero(r[0], forced_zero))} rows")

    # The approved XLSM is the Amazon upload artifact. TXT/CSV remain compatibility exports.
    xlsm_file = os.path.join(WORK_DIR, "STOCK AMZ.xlsm")
    result = export_amazon_workbook(
        output_rows[len(AMAZON_NEW_TEMPLATE_HEADERS):],
        AMAZON_NEW_TEMPLATE_HEADERS[4],
        xlsm_file,
    )
    dated_xlsm = os.path.join(
        WORK_DIR, f"STOCK AMZ {datetime.datetime.now():%Y%m%d}.xlsm"
    )
    shutil.copy2(xlsm_file, dated_xlsm)
    print(f"Amazon XLSM generated: {result['skus']} SKUs, {result['with_stock']} with stock: {dated_xlsm}")

    print(f"Writing {len(output_rows)} rows to {OUTPUT_FILE}...")
    with open(OUTPUT_FILE, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, delimiter="\t")
        writer.writerows(output_rows)

    # Also save as CSV for compatibility
    for csv_name in ("STOCK AMZ.csv", "stock amz.csv"):
        shutil.copy2(OUTPUT_FILE, f"{WORK_DIR}/{csv_name}")

    cleanup_old_dated_files()

    counts = {k: len(v) for k,v in data.items()}
    if "SG" in data and data["SG"].index[0] == "Codigo":
        counts["SG"] -= 1
    return sources, {**counts, "MD":len(trediser_stocks)}


def cleanup_old_dated_files(days=10):
    cutoff = (datetime.datetime.now() - datetime.timedelta(days=days)).strftime("%Y%m%d")
    for pattern in ("DataWeb*.csv", "STOCK AMZ *.xlsm"):
        for f in glob.glob(os.path.join(WORK_DIR, pattern)):
            m = re.search(r"(\d{8})", os.path.basename(f))
            if m and m.group(1) < cutoff:
                os.remove(f)
                print(f"Removed old dated file: {f}")


if __name__ == "__main__":
    run_fast_update()

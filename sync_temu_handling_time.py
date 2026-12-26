#!/usr/bin/env python3
"""Update Temu EU order preparation / handling time (shipmentLimitDay) by supplier.

Rules:
  - Signes Grimalt (SG, SGI, SGRI, RGSG, SGRG, SGFBA, SGRIFBA): 2 days (172800s)
  - Dcasa (CLM, DCI, CLMFBA, DC, DCA): 2 days (172800s)
  - Minerales / Vives Cortada (VC, VCI, VCT, RGVC, VCFBA, GVC): 2 days (172800s)
  - Trediser / Madelcar (MD, MDRG, MDFBA, MDCAR): 3 days (259200s)

Usage:
    python3 sync_temu_handling_time.py                          # dry-run summary
    python3 sync_temu_handling_time.py --apply --sku 41304SGI   # pilot update
    python3 sync_temu_handling_time.py --apply                  # full batch
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from dotenv import dotenv_values

from temu_api import TemuApi

DEFAULT_ENV_FILES = [
    "/Users/christianvidalwolf/AMAZON AWS SP-API/backend/.env",
    "/Users/christianvidalwolf/AMAZON AWS SP-API/.env",
    str(Path(__file__).resolve().parent / ".env"),
]
DEFAULT_LOG_FILE = (
    "/Users/christianvidalwolf/.gemini/antigravity/brain/"
    "94b7bda9-e762-4747-a460-f62f9af359cf/scratch/temu_handling_time_log.jsonl"
)

SUPPLIER_RULES: dict[str, tuple[set[str], int]] = {
    "signes_grimalt": ({"SG", "SGI", "SGRI", "RGSG", "SGRG", "SGFBA", "SGRIFBA"}, 2),
    "dcasa": ({"CLM", "DCI", "CLMFBA", "DC", "DCA"}, 2),
    "minerales": ({"VC", "VCI", "VCT", "RGVC", "VCFBA", "GVC"}, 2),
    "trediser": ({"MD", "MDRG", "MDFBA", "MDCAR"}, 3),
}

DEFAULT_COST_TEMPLATE_ID = "LFT-19950989436313801340"


def supplier_and_days_for_sku(sku: str) -> tuple[Optional[str], Optional[int]]:
    cleaned = (sku or "").strip()
    if not cleaned:
        return None, None
    match = re.search(r"([A-Za-z]+)$", cleaned)
    if not match:
        return None, None
    suffix = match.group(1).upper()
    for supplier, (suffixes, days) in SUPPLIER_RULES.items():
        if suffix in suffixes:
            return supplier, days
    return None, None


def load_temu_env(env_files: list[str] | None = None) -> dict[str, str]:
    merged: dict[str, str] = {}
    for path_str in env_files or DEFAULT_ENV_FILES:
        path = Path(path_str)
        if path.is_file():
            for key, value in dotenv_values(path).items():
                if value is not None and str(value).strip() and key not in merged:
                    merged[key] = str(value).strip()
    for key in ("TEMU_API_BASE_URL", "TEMU_APP_KEY", "TEMU_APP_SECRET", "TEMU_ACCESS_TOKEN"):
        env_val = os.getenv(key, "").strip()
        if env_val:
            merged[key] = env_val
    missing = [
        k for k in ("TEMU_API_BASE_URL", "TEMU_APP_KEY", "TEMU_APP_SECRET", "TEMU_ACCESS_TOKEN")
        if not merged.get(k)
    ]
    if missing:
        raise RuntimeError(f"Missing Temu credentials: {', '.join(missing)}")
    return merged


def extract_sku(item: dict) -> str:
    sku = (item.get("outGoodsSn") or "").strip()
    if sku:
        return sku
    sku_list = item.get("skuInfoList") or []
    if sku_list:
        return (sku_list[0].get("skuSn") or "").strip()
    return ""


def fetch_all_goods(api: TemuApi, delay: float = 0.15) -> list[dict]:
    goods: list[dict] = []
    next_token: Optional[str] = None
    seen_tokens: set[str] = set()
    while True:
        params: dict = {"goodsSearchType": "ALL", "pageSize": 100}
        if next_token:
            params["pageToken"] = next_token
        result = (api.call("temu.local.goods.list.retrieve", **params).get("result") or {})
        batch = result.get("goodsList") or []
        goods.extend(batch)
        next_token = (result.get("pagination") or {}).get("nextToken")
        if not next_token or not batch or next_token in seen_tokens:
            break
        seen_tokens.add(next_token)
        if delay > 0:
            time.sleep(delay)
    return goods


def load_completed_goods_ids(log_file: Path) -> set[str]:
    done: set[str] = set()
    if not log_file.is_file():
        return done
    with log_file.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            if rec.get("status") in ("updated", "updated_fallback_2d") and rec.get("goodsId"):
                done.add(str(rec["goodsId"]))
    return done


def append_log(log_file: Path, record: dict) -> None:
    log_file.parent.mkdir(parents=True, exist_ok=True)
    record = {"ts": datetime.now(timezone.utc).isoformat(), **record}
    with log_file.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(record, ensure_ascii=False) + "\n")


def extract_error_code(exc: Exception) -> str:
    msg = str(exc)
    match = re.search(r"bg\.local\.goods\.partial\.update:\s*(\S+)", msg)
    if match:
        return match.group(1)
    return type(exc).__name__


def main() -> int:
    parser = argparse.ArgumentParser(description="Update Temu handling time (shipmentLimitDay) by supplier.")
    parser.add_argument("--apply", action="store_true", help="Send bg.local.goods.partial.update calls (default: dry-run).")
    parser.add_argument("--limit", type=int, default=0, help="Process at most N items.")
    parser.add_argument("--sku", action="append", default=[], help="Filter to specific SKU(s) (repeatable).")
    parser.add_argument("--only-active", action="store_true", help="Only update goods with goodsStatus=ACTIVE.")
    parser.add_argument("--log-file", default=DEFAULT_LOG_FILE, help="JSONL checkpoint/progress log path.")
    parser.add_argument("--delay", type=float, default=0.22, help="Sleep seconds between update calls.")
    parser.add_argument("--env-file", action="append", default=[], help="Env file(s) with Temu credentials.")
    args = parser.parse_args()

    sku_filter = {s.strip().upper() for s in args.sku if s.strip()}
    log_path = Path(args.log_file)
    api = TemuApi(load_temu_env(args.env_file or None))

    print(f"Fetching Temu catalog (mode={'APPLY' if args.apply else 'DRY-RUN'})...", flush=True)
    all_goods = fetch_all_goods(api)
    print(f"Total Temu goods fetched: {len(all_goods)}", flush=True)

    sec_dist = Counter(g.get("shipmentLimitSecond") for g in all_goods)
    print(f"Current shipmentLimitSecond distribution: {dict(sec_dist)}", flush=True)

    already_logged = load_completed_goods_ids(log_path) if args.apply and not sku_filter else set()
    stats: dict[str, Counter] = defaultdict(Counter)
    error_codes: Counter = Counter()
    error_samples: dict[str, str] = {}
    to_process: list[tuple[dict, str, str, int]] = []

    for item in all_goods:
        gid = str(item.get("goodsId") or "")
        sku = extract_sku(item)
        status = item.get("goodsStatus") or ""
        if sku_filter and sku.upper() not in sku_filter:
            continue
        supplier, target_days = supplier_and_days_for_sku(sku)
        if not supplier or target_days is None:
            stats["unmapped"]["total"] += 1
            stats["unmapped"]["skipped_unmapped"] += 1
            continue
        stats[supplier]["total"] += 1
        if args.only_active and status != "ACTIVE":
            stats[supplier]["skipped_inactive"] += 1
            continue
        current_sec = item.get("shipmentLimitSecond")
        target_sec = target_days * 86400
        if current_sec == target_sec:
            stats[supplier]["already_ok"] += 1
            continue
        if gid in already_logged:
            stats[supplier]["skipped_logged"] += 1
            continue
        to_process.append((item, sku, supplier, target_days))

    if args.limit > 0:
        to_process = to_process[: args.limit]

    print(f"Mapped items needing update: {len(to_process)}", flush=True)
    if not args.apply:
        pending_by_sup = Counter(sup for _, _, sup, _ in to_process)
        print(f"Pending by supplier: {dict(pending_by_sup)}", flush=True)
        for sup in ("signes_grimalt", "dcasa", "minerales", "trediser", "unmapped"):
            if stats[sup]:
                print(f"  {sup:16s}: {dict(stats[sup])}", flush=True)
        return 0

    for idx, (item, sku, supplier, target_days) in enumerate(to_process, 1):
        gid = str(item.get("goodsId"))
        cost_template_id = item.get("costTemplateId") or DEFAULT_COST_TEMPLATE_ID
        payload = {
            "goodsId": int(gid),
            "goodsServicePromise": {
                "shipmentLimitDay": target_days,
                "costTemplateId": cost_template_id,
                "fulfillmentType": 1,
            },
        }
        try:
            api.call("bg.local.goods.partial.update", **payload)
            stats[supplier]["updated"] += 1
            append_log(log_path, {
                "status": "updated",
                "goodsId": gid,
                "sku": sku,
                "supplier": supplier,
                "goodsStatus": item.get("goodsStatus"),
                "fromSecond": item.get("shipmentLimitSecond"),
                "targetDays": target_days,
            })
        except Exception as exc:
            err_msg = str(exc)
            if "5000003" in err_msg or "NOT_IN_IP_WHITE_LIST" in err_msg:
                print(f"FATAL IP whitelist error on {sku} ({gid}): {err_msg}", file=sys.stderr, flush=True)
                append_log(log_path, {
                    "status": "error",
                    "goodsId": gid,
                    "sku": sku,
                    "supplier": supplier,
                    "error": err_msg,
                })
                return 2
            code = extract_error_code(exc)
            if code == "150011067" and target_days == 3:
                fallback_payload = {
                    "goodsId": int(gid),
                    "goodsServicePromise": {
                        "shipmentLimitDay": 2,
                        "costTemplateId": cost_template_id,
                        "fulfillmentType": 1,
                    },
                }
                try:
                    api.call("bg.local.goods.partial.update", **fallback_payload)
                    stats[supplier]["updated_fallback_2d"] += 1
                    append_log(log_path, {
                        "status": "updated_fallback_2d",
                        "goodsId": gid,
                        "sku": sku,
                        "supplier": supplier,
                        "goodsStatus": item.get("goodsStatus"),
                        "fromSecond": item.get("shipmentLimitSecond"),
                        "requestedDays": target_days,
                        "appliedDays": 2,
                    })
                except Exception as exc2:
                    err_msg2 = str(exc2)
                    if "5000003" in err_msg2 or "NOT_IN_IP_WHITE_LIST" in err_msg2:
                        print(f"FATAL IP whitelist error on {sku} ({gid}): {err_msg2}", file=sys.stderr, flush=True)
                        append_log(log_path, {
                            "status": "error",
                            "goodsId": gid,
                            "sku": sku,
                            "supplier": supplier,
                            "error": err_msg2,
                        })
                        return 2
                    code2 = extract_error_code(exc2)
                    error_codes[code2] += 1
                    error_samples.setdefault(code2, f"{sku} ({gid}): {err_msg2[:220]}")
                    stats[supplier]["errors"] += 1
                    append_log(log_path, {
                        "status": "error",
                        "goodsId": gid,
                        "sku": sku,
                        "supplier": supplier,
                        "goodsStatus": item.get("goodsStatus"),
                        "targetDays": 2,
                        "errorCode": code2,
                        "error": err_msg2[:500],
                    })
            else:
                error_codes[code] += 1
                error_samples.setdefault(code, f"{sku} ({gid}): {err_msg[:220]}")
                stats[supplier]["errors"] += 1
                append_log(log_path, {
                    "status": "error",
                    "goodsId": gid,
                    "sku": sku,
                    "supplier": supplier,
                    "goodsStatus": item.get("goodsStatus"),
                    "targetDays": target_days,
                    "errorCode": code,
                    "error": err_msg[:500],
                })
        if idx % 100 == 0 or idx == len(to_process):
            updated_total = sum(c["updated"] + c["updated_fallback_2d"] for c in stats.values())
            fb_total = sum(c["updated_fallback_2d"] for c in stats.values())
            err_total = sum(c["errors"] for c in stats.values())
            print(f"[{idx}/{len(to_process)}] updated={updated_total} (fallback_2d={fb_total}) errors={err_total}", flush=True)
        if args.delay > 0 and idx < len(to_process):
            time.sleep(args.delay)

    print("\n=== SUMMARY BY SUPPLIER ===", flush=True)
    for sup in ("signes_grimalt", "dcasa", "minerales", "trediser", "unmapped"):
        if stats[sup]:
            print(f"  {sup:16s}: {dict(stats[sup])}", flush=True)
    if error_codes:
        print("\n=== TOP ERROR CODES ===", flush=True)
        for code, cnt in error_codes.most_common(10):
            print(f"  {code}: {cnt}  (e.g. {error_samples[code]})", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

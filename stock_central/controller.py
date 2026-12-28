"""One morning job. During validation only the existing pipeline publishes."""
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from layout import ROOT, STATE

HERE = Path(__file__).resolve().parent
OLD = ROOT / "run_stock_update.sh"
SCRIPTS = ("auto_update_stock_fast.py","update_web_stock.py","update_cdisc_stock.py",
           "amazon_stock_workbook.py","forced_zero_stock.py","update_minerales_feed.py",
           "detect_gift_wrap.py","sync_prestashop_stock.py","fetch_minerales_email.py",
           "backup_stock_files.py","run_stock_update.sh")

def version():
    h=hashlib.sha256()
    for path in [*(ROOT/f for f in SCRIPTS), *sorted(HERE.glob("*.py")),HERE/"morning.sh",STATE/"settings.json"]:
        h.update(path.read_bytes())
    return h.hexdigest()

def select(day,history,build):
    for n in range(1,8):
        record=history.get((day-dt.timedelta(days=n)).isoformat(),{})
        if not record.get("equal") or record.get("build")!=build:
            return False
    return True

def ready():
    if (STATE/"use-legacy").exists() or not (STATE/"history.json").exists():
        return False
    today=dt.date.today()
    filedate=dt.date.fromtimestamp((ROOT/"STOCK TREDISER.xls").stat().st_mtime)
    if (today-filedate).days>14:
        return False
    return select(today,json.loads((STATE/"history.json").read_text()),version())

def main():
    previous=os.umask(0o077)
    lock=(STATE/"morning.lock").open("a")
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    today=dt.date.today().isoformat()
    marker=STATE/"morning.json"
    if marker.exists() and json.loads(marker.read_text())["day"]==today:
        print("Ya se inició la ejecución de hoy. No se repite.")
        return
    try:
        use_central=((STATE/"active").exists() and not (STATE/"use-legacy").exists()) or ready()
    except Exception as exc:
        print("Validación no disponible",type(exc).__name__)
        use_central=False
    mode="central" if use_central else "legacy"
    print("Motor",mode,today,flush=True)
    if "--run" not in sys.argv:
        return
    if use_central:
        # Keep the transition sticky, but the explicit rollback flag always wins.
        (STATE/"active").write_text(today)
    marker.write_text(json.dumps({"day":today,"mode":mode}))
    command=HERE/"morning.sh" if use_central else OLD
    os.umask(previous)
    result=subprocess.run(["/bin/bash",str(command)],cwd=ROOT)
    marker.write_text(json.dumps({"day":today,"mode":mode,"exit":result.returncode}))
    sys.exit(result.returncode)

if __name__=="__main__":
    main()

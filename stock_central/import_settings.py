"""Extract only constants from the previous generator, without running any code."""
import ast
import json
import os
from layout import ROOT, STATE

def read_settings():
    tree = ast.parse((ROOT / "auto_update_stock_fast.py").read_text())
    values = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name in {"AMAZON_NEW_TEMPLATE_HEADERS", "SKUS_FORZAR_CERO", "SKUS_ELIMINADOS", "PRECIOS_FIJOS", "SKUS_MANUALES"}:
                value = ast.literal_eval(node.value)
                values[name] = sorted(value) if isinstance(value, set) else value
        elif isinstance(node, ast.FunctionDef) and node.name == "download_files":
            values["providers"] = ast.literal_eval(next(n.value for n in node.body if isinstance(n, ast.Assign) and n.targets[0].id == "providers"))
    if len(values) != 6:
        raise ValueError("Configuración de Stock incompleta")
    return values

if __name__ == "__main__":
    os.umask(0o077)
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "settings.json").open("x") as f:
        json.dump(read_settings(), f, ensure_ascii=False, indent=2)

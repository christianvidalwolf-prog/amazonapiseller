"""Ficheros de ventas y devoluciones, uno por año natural (UTC): ventas_<año>.csv, devoluciones_<año>.csv."""

import csv
import os
from datetime import datetime, timezone
from typing import Callable, Optional

FIRST_YEAR = 2025


def sales_years(now: Optional[datetime] = None) -> list[str]:
    """Años con datos, desde 2025 hasta el año en curso."""
    now = now or datetime.now(timezone.utc)
    return [str(y) for y in range(FIRST_YEAR, max(now.year, FIRST_YEAR) + 1)]


def _read(path: str, delimiter: str, encoding: str) -> tuple[list[dict], list[str]]:
    if not os.path.exists(path):
        return [], []
    with open(path, "r", encoding=encoding) as f:
        reader = csv.DictReader(f, delimiter=delimiter)
        return list(reader), list(reader.fieldnames or [])


def _write(path: str, rows: list[dict], fieldnames: list[str], delimiter: str, encoding: str) -> None:
    # Se escribe aparte y se sustituye: un corte a medias no deja el histórico del año truncado.
    # realpath: en los worktrees estos ficheros son enlaces al original, que es el que hay que sustituir.
    path = os.path.realpath(path)
    tmp = f"{path}.tmp"
    with open(tmp, "w", newline="", encoding=encoding) as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, delimiter=delimiter, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    os.replace(tmp, path)


def upsert_by_year(
    base_dir: str,
    prefix: str,
    new_rows: list[dict],
    date_field: str,
    row_key: Callable[[dict], str],
    delimiter: str,
    encoding: str,
) -> dict[str, tuple[int, int, int]]:
    """Añade o actualiza cada fila en el fichero del año de su fecha. Devuelve {año: (nuevas, actualizadas, total)}."""
    by_year: dict[str, list[dict]] = {}
    for row in new_rows:
        year = (row.get(date_field) or "")[:4]
        if year.isdigit():
            by_year.setdefault(year, []).append(row)

    result = {}
    for year, rows in sorted(by_year.items()):
        path = os.path.join(base_dir, f"{prefix}_{year}.csv")
        existing, fieldnames = _read(path, delimiter, encoding)
        merged = {row_key(r): r for r in existing}
        before = len(merged)
        incoming = {row_key(r): r for r in rows}
        merged.update(incoming)
        ordered = sorted(merged.values(), key=lambda r: r.get(date_field) or "", reverse=True)
        _write(path, ordered, fieldnames or list(rows[0].keys()), delimiter, encoding)
        inserted = len(merged) - before
        result[year] = (inserted, len(incoming) - inserted, len(merged))
    return result

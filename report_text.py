"""Decodifica los informes de texto de Amazon.

Llegan en UTF-8. Leerlos como latin1 dejaba los nombres rotos ("ThermomÃ¨tre");
cp1252 queda solo como respaldo para un informe que no sea UTF-8 válido.
"""


def decode_report(raw: bytes) -> str:
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252", errors="replace")

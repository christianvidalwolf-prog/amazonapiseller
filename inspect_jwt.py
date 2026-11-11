import json
import base64
from check_cdiscount_catalog import get_token

def inspect_token():
    token = get_token()
    if not token:
        return
    parts = token.split(".")
    if len(parts) >= 2:
        payload_b64 = parts[1]
        # Padding
        payload_b64 += "=" * ((4 - len(payload_b64) % 4) % 4)
        payload_json = base64.b64decode(payload_b64).decode("utf-8")
        claims = json.loads(payload_json)
        print("CLAIMS DEL TOKEN:")
        for k, v in claims.items():
            print(f"  {k}: {v}")

if __name__ == "__main__":
    inspect_token()

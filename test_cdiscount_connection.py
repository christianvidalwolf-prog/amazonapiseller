import os
import requests
from dotenv import load_dotenv

# Cargar variables del .env
load_dotenv()
load_dotenv(os.path.join(os.path.dirname(__file__), "backend", ".env"))

CLIENT_ID = os.getenv("CDISCOUNT_CLIENT_ID")
CLIENT_SECRET = os.getenv("CDISCOUNT_CLIENT_SECRET")

# Endpoint exacto de Octopia
TOKEN_URL = "https://auth.octopia.com/auth/realms/maas/protocol/openid-connect/token"

def test_cdiscount_auth():
    print("=" * 60)
    print(" Probando autenticación con Cdiscount / Octopia API")
    print("=" * 60)

    if not CLIENT_ID or not CLIENT_SECRET:
        print("\n❌ Error: CDISCOUNT_CLIENT_ID o CDISCOUNT_CLIENT_SECRET no están en el .env")
        return None

    print(f"🔹 Client ID: {CLIENT_ID[:8]}... (oculto por seguridad)")
    print(f"🔹 Solicitando token a: {TOKEN_URL}")

    payload = {
        "grant_type": "client_credentials",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET
    }
    headers = {
        "Content-Type": "application/x-www-form-urlencoded"
    }

    try:
        response = requests.post(TOKEN_URL, data=payload, headers=headers, timeout=15)
        print(f"Status Code: {response.status_code}")

        if response.status_code == 200:
            data = response.json()
            access_token = data.get("access_token")
            expires_in = data.get("expires_in")
            token_type = data.get("token_type", "Bearer")
            scope = data.get("scope", "")

            print("\n AUTENTICACIÓN EXITOSA CON CDISCOUNT / OCTOPIA!")
            print(f" Tipo de Token: {token_type}")
            print(f"⏱  Duración: {expires_in} segundos (~{expires_in // 60} minutos)")
            print(f" Scopes activos: {scope}")
            
            # Guardamos temporalmente el token para siguientes pruebas
            print("\n Tu cuenta y credenciales están 100% validadas y activas.")
            return access_token
        else:
            print(f"\n❌ Error al obtener token ({response.status_code}):")
            print(response.text)
            return None

    except Exception as e:
        print(f"\n❌ Error de conexión: {e}")
        return None

if __name__ == "__main__":
    test_cdiscount_auth()

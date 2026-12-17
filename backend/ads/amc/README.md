# AMC SQL Playbook (Amazon Marketing Cloud)

Actualmente `GET /amc/accounts` devuelve vacío (`[]`) porque la cuenta aún no tiene instancia AMC aprovisionada.
Para activar AMC sin coste fijo (incluido para marcas con Brand Registry en Sponsored Ads):

1. Entra en **Amazon Advertising Console → Measurement & Reporting → Amazon Marketing Cloud**.
2. Crea/solicita una nueva instancia vinculada a **`VidalRegals ES`** (`amzn1.ads-account.g.brlvxcbb1ppdq1d4rqoldtjqx`).
3. Una vez aprobada, ejecuta directamente cualquiera de las consultas de esta carpeta desde Antigravity mediante el MCP **`amazon-ads`** (`amc-execute_query` / `amc-create_workflow`):
   - `01_path_to_conversion.sql`: ventas asistidas entre SP Auto / SD / SB y SP Exact / Marca.
   - `02_cart_abandoners_audience.sql`: audiencia de carritos abandonados y visitas 14d sin compra para bid boosting en SP y SD.
   - `03_ntb_and_time_to_conversion.sql`: clientes nuevos a la marca (*New-to-Brand*) y horas medias hasta conversión por ASIN.

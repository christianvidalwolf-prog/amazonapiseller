# Stock y precios

El Mac genera los ficheros en ~/Stock. El envío a Amazon sigue siendo responsabilidad exclusiva del proceso de las 09 h. El informe de Supabase Storage privado stock-central contiene proyecciones según la versión instalada, no acuses de aceptación.

El directorio privado ~/Library/Application Support/MarketplaceStock contiene settings.json (import_settings.py), mailbox, history.json y current con la versión instalada. Para instalar una versión copia stock_central y sus dependencias de proyección (sync_daily_stock_amz, auth, blocked_skus, price_overrides y ficheros de reglas de la raíz) y enlaza .env fuera del repositorio. Usa python3 test_gate.py desde stock_central para probar el bloqueo.

launchd ejecuta controller.py --run a las 07 h. Sin --run solo muestra el modo. Delega en el proceso anterior hasta verificar siete fechas consecutivas del mismo motor sin discrepancias ni alertas. Después usa morning.sh con los auxiliares locales de SellerBoard, DCasa y FBA. Para volver al flujo anterior crea el fichero vacío use-legacy en el directorio privado antes de las 07 h. No repitas una ejecución parcial sin revisar los envíos.

audit.py --publish a las 08 h 35 y 11 h 45 recalcula en un directorio temporal con los datos descargados y las plantillas anteriores. Solo publica el informe. Tras la transición verifica la reproducibilidad del central. Si faltan entradas se conserva el último informe y se debe revisar audit.log.

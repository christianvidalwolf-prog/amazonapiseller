#!/usr/bin/env python3
"""
Script para aplicar correcciones al sistema Cdiscount
"""

import os
import sys
import csv
import json
from datetime import datetime


def fix_env_file():
    """Corregir archivo .env"""
    print("🔧 Corrigiendo archivo .env")
    
    env_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/.env"
    
    with open(env_file, 'r') as f:
        lines = f.readlines()
    
    # Verificar si CDISCOUNT_API_KEY está presente y tiene valor
    has_api_key = False
    for line in lines:
        if line.strip().startswith('CDISCOUNT_API_KEY='):
            key, value = line.split('=', 1)
            if value.strip() and value.strip() != 'None':
                has_api_key = True
            break
    
    if not has_api_key:
        # Agregar API Key
        lines.append("\n# API Key de Cdiscount (OBTENER del panel de vendedor)")
        lines.append("CDISCOUNT_API_KEY=YOUR_API_KEY_HERE\n")
        
        with open(env_file, 'w') as f:
            f.writelines(lines)
        
        print("   ✅ Agregado CDISCOUNT_API_KEY placeholder")
    else:
        print("   ✅ CDISCOUNT_API_KEY ya está configurado")


def fix_api_client():
    """Corregir cliente API"""
    print("\n🔧 Corrigiendo cliente API")
    
    api_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/api_client.py"
    
    with open(api_file, 'r') as f:
        content = f.read()
    
    # Corregir URL base
    content = content.replace(
        'return "https://api.cdiscount.com"',
        'return "https://mp.cdiscount.com"'
    )
    content = content.replace(
        'return "https://api-sandbox.cdiscount.com"',
        'return "https://mp-sandbox.cdiscount.com"'
    )
    
    # Corregir endpoint de prueba
    content = content.replace(
        'test_url = f"{self.base_url}/OpenApi/authentication"',
        'test_url = f"{self.base_url}/OpenApi/products?page=1&pageSize=1"'
    )
    
    with open(api_file, 'w') as f:
        f.write(content)
    
    print("   ✅ URLs de API corregidas")


def create_sample_products():
    """Crear archivo de productos de ejemplo"""
    print("\n📦 Creando archivo de productos de ejemplo")
    
    product_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv"
    
    # Sample products
    products = [
        {
            "Sku": "TEST001",
            "Ean": "1234567890123",
            "Name": "Test Product 1",
            "Brand": "Test Brand",
            "Description": "Sample test product",
            "Price": "29.99",
            "Stock": "10",
            "Category": "Electronics",
            "Images": "https://example.com/image1.jpg"
        },
        {
            "Sku": "TEST002",
            "Ean": "1234567890124",
            "Name": "Test Product 2",
            "Brand": "Test Brand",
            "Description": "Another test product",
            "Price": "39.99",
            "Stock": "5",
            "Category": "Home",
            "Images": "https://example.com/image2.jpg"
        }
    ]
    
    with open(product_file, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=products[0].keys())
        writer.writeheader()
        writer.writerows(products)
    
    print(f"   ✅ Archivo creado: {product_file}")


def create_setup_script():
    """Crear script de setup"""
    print("\n🚀 Creando script de setup")
    
    setup_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/setup.sh"
    
    setup_content = '''#!/bin/bash

echo "🚀 Setting up Cdiscount Product Creator"
echo "====================================="

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 not found"
    exit 1
fi

# Check pip
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 not found"
    exit 1
fi

# Install requirements
echo "💾 Installing dependencies..."
pip3 install -r requirements.txt

# Check .env file
if [ ! -f ".env" ]; then
    echo "⚠️ .env file not found"
    echo "   Copying .env.example to .env..."
    cp .env.example .env
    echo "   ⚠️ EDIT .env with your Cdiscount credentials"
else
    echo "✅ .env file found"
fi

# Check product file
PRODUCT_FILE="/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv"
if [ ! -f "$PRODUCT_FILE" ]; then
    echo "⚠️ Product file not found"
    echo "   Create your product CSV file at: $PRODUCT_FILE"
fi

echo ""
echo "🎉 Setup complete!"
echo ""
echo "To run manually:"
echo "  python3 -m cdiscount.main create --source csv --path $PRODUCT_FILE --batch-size 50"
echo ""
echo "For cron execution:"
echo "  python3 -m cdiscount.main cron --source csv --path $PRODUCT_FILE"
'''
    
    with open(setup_file, 'w') as f:
        f.write(setup_content)
    
    os.chmod(setup_file, 0o755)
    print(f"   ✅ Setup script created: {setup_file}")


def create_crontab():
    """Crear archivo crontab"""
    print("\n⏰ Creando archivo crontab")
    
    cron_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/crontab.txt"
    
    cron_content = '''# Crontab for Cdiscount product creation
# Runs every hour to create 50 products
# Format: minute hour day month day_of_week command

# Create 50 products every hour (on the hour)
0 * * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main cron --source csv --path /Users/christianvidalwolf/orca/amazonapiseller/cdiscount/productos_pendientes_cdiscount.csv --batch-size 50

# Statistics every 6 hours
0 */6 * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main stats --hours 24

# Cleanup logs daily at midnight
0 0 * * * cd /Users/christianvidalwolf/orca/amazonapiseller/cdiscount && /usr/bin/python3 -m cdiscount.main cleanup --days 30
'''
    
    with open(cron_file, 'w') as f:
        f.write(cron_content)
    
    print(f"   ✅ Crontab file created: {cron_file}")
    print("   To install: crontab " + cron_file)


def create_monitoring_script():
    """Crear script de monitoreo"""
    print("\n📊 Creando script de monitoreo")
    
    monitor_file = "/Users/christianvidalwolf/orca/amazonapiseller/cdiscount/monitor.py"
    
    monitor_content = '''#!/usr/bin/env python3
import os
import sys
import json
import time
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from cron_manager import get_stats
from product_creator import creator

def show_dashboard():
    print("\\n" + "="*60)
    print("📊 CDISCOUNT PRODUCT CREATION DASHBOARD")
    print("="*60)
    
    while True:
        try:
            os.system('clear' if os.name == 'posix' else 'cls')
            
            print("📊 CDISCOUNT PRODUCT CREATION DASHBOARD")
            print("="*60)
            print(f"📅 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
            print()
            
            # Current session stats
            session_stats = creator.get_stats()
            print("📈 CURRENT SESSION:")
            print(f"   ✅ Created: {session_stats.get('total_created', 0)}")
            print(f"   ❌ Failed: {session_stats.get('total_failed', 0)}")
            print(f"   ⏱️ Uptime: {session_stats.get('uptime', 0):.1f}s")
            print(f"   📊 Rate: {session_stats.get('creation_rate', 0):.2f} products/hour")
            print()
            
            # Historical stats
            try:
                cron_stats = get_stats(hours=24)
                total_created = cron_stats.get('total', {}).get('created', 0)
                total_failed = cron_stats.get('total', {}).get('failed', 0)
                
                print("📈 LAST 24 HOURS:")
                print(f"   ✅ Total created: {total_created}")
                print(f"   ❌ Total failed: {total_failed}")
                
                if total_created > 0:
                    success_rate = total_created / (total_created + total_failed) * 100
                    print(f"   📊 Success rate: {success_rate:.1f}%")
                
                print()
                
                # Hourly stats
                hourly = cron_stats.get('hourly', {})
                if hourly:
                    print("🕐 HOURLY STATS (last 6 hours):")
                    sorted_hours = sorted(hourly.keys(), reverse=True)[:6]
                    for hour_key in sorted_hours:
                        hour_data = hourly[hour_key]
                        created = hour_data.get('created', 0)
                        failed = hour_data.get('failed', 0)
                        print(f"   {hour_key.replace('_', ' ')}: ✅{created} ❌{failed}")
                print()
                
            except Exception as e:
                print(f"⚠️ Could not load historical stats: {e}")
                print()
            
            # Goals
            print("🎯 GOALS:")
            print(f"   Target per hour: 50 products")
            print(f"   Daily progress: {total_created}/200 products (assuming 4 hours)")
            print()
            
            next_execution = datetime.now() + timedelta(hours=1)
            print(f"⏰ NEXT AUTOMATIC EXECUTION: {next_execution.strftime('%H:%M:%S')}")
            print()
            
            if total_created == 0:
                print("💡 TIPS:")
                print("   1. Check .env file has valid credentials")
                print("   2. Check product file exists and has correct format")
                print("   3. Test connection: python3 -m cdiscount.main test")
                print()
            
            print("="*60)
            print("Press Ctrl+C to exit...")
            print("="*60)
            
            time.sleep(30)
            
        except KeyboardInterrupt:
            print("\\n👋 Exiting dashboard...")
            break
        except Exception as e:
            print(f"\\n❌ Dashboard error: {e}")
            time.sleep(10)

if __name__ == "__main__":
    show_dashboard()
'''
    
    with open(monitor_file, 'w') as f:
        f.write(monitor_content)
    
    print(f"   ✅ Monitoring script created: {monitor_file}")
    print("   To run: python3 monitor.py")


def main():
    print("🚀 FIXING CDISCOUNT PRODUCT CREATION SYSTEM")
    print("=" * 60)
    print(f"📅 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print()
    
    # Apply fixes
    fix_env_file()
    fix_api_client()
    create_sample_products()
    create_setup_script()
    create_crontab()
    create_monitoring_script()
    
    print("\n" + "=" * 60)
    print("🎉 ALL FIXES APPLIED!")
    print("=" * 60)
    print("\n📋 NEXT STEPS:")
    print("   1. Edit .env with your real Cdiscount credentials")
    print("   2. Replace sample product file with your real data")
    print("   3. Run: bash setup.sh")
    print("   4. Set up cron: crontab crontab.txt")
    print("   5. Monitor: python3 monitor.py")
    print("\n🔗 IMPORTANT LINKS:")
    print("   - Cdiscount API Documentation: https://developer.cdiscount.com")
    print("   - Get API credentials: https://seller.cdiscount.com")


if __name__ == "__main__":
    main()
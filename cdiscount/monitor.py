#!/usr/bin/env python3
import os
import sys
import json
import time
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from cron_manager import get_stats
from product_creator import creator

def show_dashboard():
    print("\n" + "="*60)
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
            print("\n👋 Exiting dashboard...")
            break
        except Exception as e:
            print(f"\n❌ Dashboard error: {e}")
            time.sleep(10)

if __name__ == "__main__":
    show_dashboard()

"""Private configuration is deliberately outside Git and the Vercel deployment."""
import os
from pathlib import Path

STATE = Path.home() / "Library/Application Support/MarketplaceStock"
ROOT = Path(os.environ.get("STOCK_DATA_DIR", Path.home() / "Stock")).resolve()

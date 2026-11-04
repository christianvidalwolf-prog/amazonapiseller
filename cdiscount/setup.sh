#!/bin/bash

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

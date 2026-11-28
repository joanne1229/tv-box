#!/bin/bash
# TV Box Pi 5 Setup Script
# Run this after first boot with: bash pi-setup.sh

set -e

echo "=================================="
echo "  TV Box Pi 5 Setup Script"
echo "=================================="

# Update system
echo ""
echo "[1/6] Updating system..."
sudo apt update && sudo apt full-upgrade -y

# Install Node.js 20 LTS
echo ""
echo "[2/6] Installing Node.js 20 LTS..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install Chromium (should already be installed)
echo ""
echo "[3/6] Ensuring Chromium is installed..."
sudo apt install -y chromium-browser

# Clone/setup the TV Box project (if not already present)
echo ""
echo "[4/6] Setting up TV Box project..."
cd /home/$USER

if [ ! -d "tvbox-launcher" ]; then
  echo "Please copy the tvbox-launcher folder to /home/$USER/"
  echo "You can use scp or a USB drive"
  exit 1
fi

cd tvbox-launcher
npm install

# Build the launcher
echo ""
echo "[5/6] Building the launcher..."
npm run build

# Setup autostart for kiosk mode
echo ""
echo "[6/6] Configuring kiosk autostart..."

mkdir -p ~/.config/labwc

cat > ~/.config/labwc/autostart << 'EOF'
# TV Box Kiosk Mode
# Start the controller server
node /home/pi/tvbox-launcher/server/controller.js &

# Wait for server to start
sleep 2

# Start Chromium in kiosk mode
chromium-browser \
  --kiosk \
  --noerrdialogs \
  --disable-infobars \
  --disable-session-crashed-bubble \
  --disable-restore-session-state \
  --remote-debugging-port=9222 \
  --user-data-dir=/home/pi/.chromium-kiosk \
  --app=file:///home/pi/tvbox-launcher/dist/index.html &
EOF

echo ""
echo "=================================="
echo "  Setup Complete!"
echo "=================================="
echo ""
echo "The TV Box will auto-start on next boot."
echo ""
echo "To start manually:"
echo "  1. Run: npm run controller"
echo "  2. Open Chromium with: chromium-browser --kiosk --remote-debugging-port=9222 file:///home/$USER/tvbox-launcher/dist/index.html"
echo ""
echo "Connect your phone to: http://$(hostname -I | awk '{print $1}'):8080"
echo ""

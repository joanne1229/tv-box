#!/bin/bash
# Install uBlock Origin for Chromium on Pi
# This provides better ad blocking than hosts file alone

echo "Installing uBlock Origin for Chromium..."

# Create extensions directory
mkdir -p ~/.config/chromium/External\ Extensions

# uBlock Origin extension ID
UBLOCK_ID="cjpalhdlnbpafiamejdnhcphjbkeiagm"

# Create preference file to auto-install uBlock Origin
cat > ~/.config/chromium/External\ Extensions/${UBLOCK_ID}.json << 'EOF'
{
  "external_update_url": "https://clients2.google.com/service/update2/crx"
}
EOF

echo "uBlock Origin will be installed on next Chromium launch."
echo ""
echo "Note: In kiosk mode, you may need to configure uBlock before going fullscreen."
echo "Or use the hosts file method (adblock-hosts.sh) which works without extensions."

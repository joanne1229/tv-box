#!/bin/bash
# Ad blocking via hosts file for TV Box
# Run with: sudo bash adblock-hosts.sh

echo "Setting up ad blocking via hosts file..."

# Backup original hosts
sudo cp /etc/hosts /etc/hosts.backup

# Download StevenBlack's unified hosts (ads + malware)
curl -sSL https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts | sudo tee -a /etc/hosts > /dev/null

echo "Ad blocking hosts file installed!"
echo "Restart Chromium for changes to take effect."
echo ""
echo "To undo: sudo cp /etc/hosts.backup /etc/hosts"

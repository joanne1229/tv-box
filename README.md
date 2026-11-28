# TV Box Launcher

A TV-style streaming interface for Raspberry Pi 5, controlled from your phone.

```
Phone (web remote PWA) --WebSocket--> Node controller --> Chromium kiosk --> HDMI --> TV
```

## Features

- **TV-Optimized UI**: Large fonts, high contrast, smooth animations designed for 55" TVs
- **Phone Remote**: D-pad navigation, trackpad, keyboard input, quick site access
- **Website Wrapper**: Clean overlay for streaming sites with Home button
- **Per-Site Tweaks**: Custom CSS/JS for TV-friendlier viewing

## Project Structure

```
tvbox-launcher/
├── src/                    # Svelte launcher
│   ├── App.svelte         # Main launcher grid
│   ├── lib/
│   │   ├── SiteWrapper.svelte  # Website wrapper with overlay
│   │   └── siteTweaks.js       # Per-site CSS/JS tweaks
│   └── sites.js           # Site configuration
├── server/
│   ├── controller.js      # Node WebSocket + CDP bridge
│   └── remote/            # Phone remote PWA
│       ├── index.html     # Remote interface
│       ├── manifest.json  # PWA manifest
│       └── sw.js          # Service worker
├── dist/                  # Built launcher (after npm run build)
└── pi-setup.sh           # Pi setup script
```

## Development (on your computer)

```bash
# Install dependencies
npm install

# Run launcher dev server (hot reload)
npm run dev

# In another terminal, run the controller
npm run controller
```

Open http://localhost:5173 in your browser to see the launcher.

## Pi Setup

### 1. Flash Pi OS

Use Raspberry Pi Imager to flash **Raspberry Pi OS (64-bit)** with:
- Hostname: `tvbox`
- Wi-Fi: your 5GHz network
- SSH: enabled
- Username/password: your choice

### 2. First Boot

```bash
# SSH into the Pi
ssh pi@tvbox.local

# Update system
sudo apt update && sudo apt full-upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### 3. Copy Project to Pi

From your computer:
```bash
scp -r tvbox-launcher pi@tvbox.local:~/
```

### 4. Build on Pi

```bash
cd ~/tvbox-launcher
npm install
npm run build
```

### 5. Configure Kiosk Mode

Create autostart file:
```bash
mkdir -p ~/.config/labwc
nano ~/.config/labwc/autostart
```

Add:
```bash
# Start controller server
node /home/pi/tvbox-launcher/server/controller.js &

sleep 2

# Start Chromium in kiosk mode
chromium-browser \
  --kiosk \
  --noerrdialogs \
  --disable-infobars \
  --remote-debugging-port=9222 \
  --app=file:///home/pi/tvbox-launcher/dist/index.html &
```

### 6. Reboot

```bash
sudo reboot
```

## Using the Remote

1. Find your Pi's IP: `hostname -I` on the Pi
2. On your phone, open: `http://<pi-ip>:8080`
3. Add to home screen for PWA experience

### Remote Controls

| Tab | Features |
|-----|----------|
| **D-Pad** | Arrow navigation, OK/Select, Back, Home, Volume, Play/Pause |
| **Trackpad** | Swipe to move cursor, tap to click, scroll buttons |
| **Keyboard** | Type text, quick keys (Enter, Esc, Tab, Fullscreen) |
| **Sites** | Direct access to any site |

## Adding Sites

Edit `src/sites.js`:

```javascript
{
  id: "mysite",
  name: "My Site",
  url: "https://example.com",
  color: "#FF0000",
  gradient: "linear-gradient(135deg, #FF0000 0%, #CC0000 100%)",
  icon: "🎬",
  category: "streaming"
}
```

Then rebuild: `npm run build`

## Per-Site Tweaks

Edit `src/lib/siteTweaks.js` to add custom CSS/JS for specific sites:

```javascript
mysite: {
  css: `
    /* Hide annoying elements */
    .header { display: none !important; }

    /* Bigger text for TV */
    body { font-size: 1.25rem !important; }
  `,
  js: `
    // Auto-enable theater mode
    document.querySelector('.theater-btn')?.click();
  `
}
```

## Troubleshooting

### Remote not connecting
- Check Pi and phone are on same Wi-Fi network
- Verify port 8080 is accessible: `curl http://<pi-ip>:8080`

### CDP not connecting
- Ensure Chromium started with `--remote-debugging-port=9222`
- Check if another Chrome instance is running

### Sites not loading in iframe
- Many sites block iframe embedding (X-Frame-Options)
- These sites still work but tweaks must be applied via CDP

### Audio not working
- Ensure HDMI audio output is selected in Pi settings
- Some sites require user interaction before audio plays

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│                        Phone                                │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              PWA Remote (port 8080)                  │  │
│  │  D-Pad | Trackpad | Keyboard | Sites                 │  │
│  └──────────────────────────────────────────────────────┘  │
└──────────────────────────┬─────────────────────────────────┘
                           │ WebSocket
                           ▼
┌────────────────────────────────────────────────────────────┐
│                     Raspberry Pi 5                          │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           Node Controller (controller.js)            │  │
│  │  - Serves remote PWA                                 │  │
│  │  - WebSocket server for phone                        │  │
│  │  - CDP client for Chromium                           │  │
│  └──────────────────────────┬───────────────────────────┘  │
│                             │ CDP (port 9222)              │
│                             ▼                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Chromium (kiosk mode)                   │  │
│  │  ┌────────────────────────────────────────────────┐  │  │
│  │  │          Svelte Launcher (dist/)               │  │  │
│  │  │  - Tile grid of sites                          │  │  │
│  │  │  - Keyboard navigation                         │  │  │
│  │  │  - SiteWrapper with iframe + overlay           │  │  │
│  │  └────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────┘  │
└──────────────────────────┬─────────────────────────────────┘
                           │ HDMI
                           ▼
                    ┌──────────────┐
                    │     TV       │
                    │   (55")      │
                    └──────────────┘
```

## License

MIT

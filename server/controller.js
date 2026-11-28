/**
 * TV Box Controller Server
 *
 * This server:
 * 1. Serves the phone remote PWA
 * 2. Accepts WebSocket connections from the phone remote
 * 3. Connects to Chromium via CDP (Chrome DevTools Protocol)
 * 4. Translates remote commands to browser actions
 */

import { WebSocketServer, WebSocket } from "ws";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const CONFIG = {
  port: 8080,
  cdpPort: 9222,
  cdpHost: "localhost",
  // Launcher URL - change this based on your setup
  // Dev: http://localhost:5173
  // Pi:  file:///home/pi/tvbox-launcher/dist/index.html
  launcherUrl: process.env.LAUNCHER_URL || "http://localhost:5173"
};

// Connected clients
const clients = new Set();
let cdpConnection = null;
let cdpSessionId = null;

/**
 * Connect to Chromium via CDP
 */
async function connectToCDP() {
  try {
    // Get the WebSocket debugger URL
    const response = await fetch(`http://${CONFIG.cdpHost}:${CONFIG.cdpPort}/json`);
    const targets = await response.json();

    // Find the main page target
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) {
      console.log("No page target found, retrying in 2s...");
      setTimeout(connectToCDP, 2000);
      return;
    }

    console.log(`Connecting to CDP: ${pageTarget.webSocketDebuggerUrl}`);

    cdpConnection = new WebSocket(pageTarget.webSocketDebuggerUrl);

    cdpConnection.on("open", async () => {
      console.log("CDP connection established");

      // Enable necessary domains (some may not be available in all browsers)
      try {
        await sendCDP("Runtime.enable");
        console.log("  - Runtime.enable OK");
      } catch (e) {
        console.log("  - Runtime.enable failed:", e.message);
      }

      try {
        await sendCDP("Page.enable");
        console.log("  - Page.enable OK");
      } catch (e) {
        console.log("  - Page.enable failed:", e.message);
      }

      try {
        await sendCDP("Input.enable");
        console.log("  - Input.enable OK");
      } catch (e) {
        console.log("  - Input.enable not available (normal for some browsers)");
      }

      broadcastToClients({ type: "cdp_connected" });
    });

    cdpConnection.on("message", (data) => {
      const message = JSON.parse(data.toString());
      handleCDPMessage(message);
    });

    cdpConnection.on("close", () => {
      console.log("CDP connection closed, reconnecting...");
      cdpConnection = null;
      broadcastToClients({ type: "cdp_disconnected" });
      setTimeout(connectToCDP, 2000);
    });

    cdpConnection.on("error", (err) => {
      console.error("CDP error:", err.message);
    });
  } catch (err) {
    console.log(`CDP not available (${err.message}), retrying in 2s...`);
    setTimeout(connectToCDP, 2000);
  }
}

let cdpMessageId = 1;
const cdpCallbacks = new Map();

function sendCDP(method, params = {}) {
  return new Promise((resolve, reject) => {
    if (!cdpConnection || cdpConnection.readyState !== WebSocket.OPEN) {
      reject(new Error("CDP not connected"));
      return;
    }

    const id = cdpMessageId++;
    cdpCallbacks.set(id, { resolve, reject });

    cdpConnection.send(
      JSON.stringify({
        id,
        method,
        params
      })
    );

    // Timeout after 5 seconds
    setTimeout(() => {
      if (cdpCallbacks.has(id)) {
        cdpCallbacks.delete(id);
        reject(new Error("CDP timeout"));
      }
    }, 5000);
  });
}

function handleCDPMessage(message) {
  if (message.id && cdpCallbacks.has(message.id)) {
    const { resolve, reject } = cdpCallbacks.get(message.id);
    cdpCallbacks.delete(message.id);

    if (message.error) {
      reject(new Error(message.error.message));
    } else {
      resolve(message.result);
    }
  }

  // Handle CDP events if needed
  if (message.method) {
    // Can handle events like Page.loadEventFired, etc.
  }
}

/**
 * Handle commands from phone remote
 */
async function handleRemoteCommand(command) {
  console.log("Remote command:", command);

  try {
    switch (command.type) {
      case "navigate":
        await sendKey(command.direction);
        break;

      case "select":
        await sendKey("Enter");
        break;

      case "back":
        await sendKey("Escape");
        break;

      case "home":
        // Navigate back to the launcher
        await sendCDP("Page.navigate", { url: CONFIG.launcherUrl });
        break;

      case "back_browser":
        // Browser back button
        await sendCDP("Page.navigateToHistoryEntry", { entryId: -1 }).catch(() => {
          // Fallback: go to launcher
          sendCDP("Page.navigate", { url: CONFIG.launcherUrl });
        });
        break;

      case "keypress":
        await sendKey(command.key);
        break;

      case "type":
        await typeText(command.text);
        // If enterAfter flag is set, press Enter
        if (command.enterAfter) {
          await sendKey("Enter");
        }
        break;

      case "click_at":
        // Click at specific coordinates using JavaScript
        await executeJS(`
          (function() {
            const x = ${command.x};
            const y = ${command.y};
            const el = document.elementFromPoint(x, y);
            if (el) {
              el.click();
              el.focus();
            }
          })()
        `);
        break;

      case "focus_search":
        // Try to focus common search inputs
        await executeJS(`
          (function() {
            const selectors = [
              'input[type="search"]',
              'input[name="search"]',
              'input[name="q"]',
              'input[placeholder*="search" i]',
              'input[placeholder*="Search" i]',
              '#search',
              '.search-input',
              'input[type="text"]'
            ];
            for (const sel of selectors) {
              const el = document.querySelector(sel);
              if (el) {
                el.focus();
                el.click();
                return true;
              }
            }
            return false;
          })()
        `);
        break;

      case "close_popup":
        // Aggressively close popups, ads, overlays
        await executeJS(`
          (function() {
            let closed = 0;

            // 0. First, click CANCEL/NO/CLOSE buttons on dialogs
            const cancelSelectors = [
              'button:contains("CANCEL")', 'button:contains("Cancel")', 'button:contains("No")',
              'button:contains("Close")', 'button:contains("Dismiss")', 'button:contains("Skip")',
              'a:contains("CANCEL")', 'a:contains("Cancel")', 'a:contains("No")'
            ];

            // Click any CANCEL/NO/CLOSE/DISMISS buttons
            document.querySelectorAll('button, a, div[role="button"], span[role="button"], div[class*="button"], span[class*="btn"]').forEach(el => {
              const text = el.textContent.trim().toUpperCase();
              if (text === 'CANCEL' || text === 'NO' || text === 'CLOSE' || text === 'X' ||
                  text === 'DISMISS' || text === 'SKIP' || text === 'NO THANKS' ||
                  text === 'NOT NOW' || text === 'MAYBE LATER' || text === 'LATER' ||
                  text === 'NO, THANKS' || text === 'DECLINE' || text === 'DENY') {
                try {
                  el.click();
                  closed++;
                  console.log('Clicked:', text);
                } catch(e) {}
              }
            });

            // Also try to find and remove the entire dialog/modal container
            document.querySelectorAll('div, section').forEach(el => {
              const style = window.getComputedStyle(el);
              // Look for modal-like dialogs (centered, fixed/absolute, with backdrop)
              if ((style.position === 'fixed' || style.position === 'absolute') &&
                  parseInt(style.zIndex) > 1000) {
                // Check if it contains "install" or "download" text (likely spam)
                const text = el.textContent.toLowerCase();
                if (text.includes('install') || text.includes('download') ||
                    text.includes('opera') || text.includes('extension') ||
                    text.includes('unlock') || text.includes('adblocker')) {
                  el.remove();
                  closed++;
                  console.log('Removed spam dialog');
                }
              }
            });

            // 1. Click close buttons
            const closeSelectors = [
              '[aria-label="Close"]', '[aria-label="close"]', '[aria-label="Dismiss"]',
              '.close-button', '.close-btn', '.closeButton', '.close',
              '.modal-close', '.popup-close', '.overlay-close',
              'button[class*="close"]', 'div[class*="close"]', 'span[class*="close"]',
              '[data-dismiss="modal"]', '[data-dismiss]',
              '.dismiss', '.skip', '.skip-ad', '.skip-button',
              '.ad-close', '.ad-skip', '[class*="AdClose"]',
              'button[title="Close"]', 'button[title="close"]',
              '.icon-close', '.icon-x', '[class*="icon-close"]',
              '.btn-close', '.x-button', '.exit-button'
            ];

            closeSelectors.forEach(sel => {
              document.querySelectorAll(sel).forEach(el => {
                try { el.click(); closed++; } catch(e) {}
              });
            });

            // 2. Remove common ad/popup overlays
            const removeSelectors = [
              '[class*="popup"]', '[class*="Popup"]', '[class*="modal"]', '[class*="Modal"]',
              '[class*="overlay"]', '[class*="Overlay"]',
              '[class*="ad-"]', '[class*="Ad-"]', '[class*="ads-"]', '[class*="Ads-"]',
              '[class*="banner"]', '[class*="Banner"]',
              '[id*="popup"]', '[id*="modal"]', '[id*="overlay"]', '[id*="ad-"]',
              '[class*="newsletter"]', '[class*="subscribe"]', '[class*="signup"]',
              '[class*="cookie"]', '[class*="Cookie"]', '[class*="consent"]',
              '[class*="notification"]', '[class*="toast"]',
              'iframe[src*="ads"]', 'iframe[src*="doubleclick"]', 'iframe[src*="googlesyndication"]',
              '[class*="interstitial"]', '[class*="splash"]',
              '[class*="sticky"]', '[class*="fixed"][class*="bottom"]'
            ];

            removeSelectors.forEach(sel => {
              document.querySelectorAll(sel).forEach(el => {
                // Don't remove video players or main content
                if (el.querySelector('video') || el.classList.contains('player')) return;
                // Check if it looks like an overlay (fixed/absolute position, high z-index)
                const style = window.getComputedStyle(el);
                if (style.position === 'fixed' || style.position === 'absolute') {
                  if (parseInt(style.zIndex) > 100 || style.zIndex === 'auto') {
                    el.remove();
                    closed++;
                  }
                }
              });
            });

            // 3. Remove elements blocking clicks (high z-index overlays)
            document.querySelectorAll('*').forEach(el => {
              const style = window.getComputedStyle(el);
              if (style.position === 'fixed' && parseInt(style.zIndex) > 9000) {
                if (!el.querySelector('video') && !el.closest('video')) {
                  el.remove();
                  closed++;
                }
              }
            });

            // 4. Re-enable scrolling
            document.body.style.overflow = 'auto';
            document.documentElement.style.overflow = 'auto';

            // 5. Press Escape
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));

            return closed;
          })()
        `);
        break;

      case "nuke_ads":
        // Nuclear option - remove ALL ads and overlays aggressively
        await executeJS(`
          (function() {
            // Remove iframes (most ads are iframes)
            document.querySelectorAll('iframe').forEach(el => {
              const src = el.src || '';
              if (src.includes('ad') || src.includes('banner') || src.includes('popup') ||
                  src.includes('doubleclick') || src.includes('googlesyndication') ||
                  !src.includes(location.hostname)) {
                el.remove();
              }
            });

            // Remove fixed position elements (usually overlays/ads)
            document.querySelectorAll('*').forEach(el => {
              const style = window.getComputedStyle(el);
              if (style.position === 'fixed') {
                const dominated = el.querySelector('video, .player, [class*="player"]');
                if (!dominated && el.id !== 'tvbox-cursor') {
                  const rect = el.getBoundingClientRect();
                  // If it covers significant screen area, it's probably an overlay
                  if (rect.width > 300 && rect.height > 200) {
                    el.remove();
                  }
                }
              }
            });

            // Remove known ad classes
            const adClasses = ['ad', 'ads', 'advert', 'advertisement', 'sponsor', 'promoted',
                               'banner', 'popup', 'modal', 'overlay', 'interstitial'];
            adClasses.forEach(cls => {
              document.querySelectorAll(\`[class*="\${cls}"]\`).forEach(el => {
                if (!el.querySelector('video')) el.remove();
              });
            });

            // Enable scrolling
            document.body.style.overflow = 'auto';
            document.body.style.pointerEvents = 'auto';
            document.querySelectorAll('*').forEach(el => {
              el.style.pointerEvents = '';
            });

            return 'Nuked!';
          })()
        `);
        break;

      case "mouse_move":
        // Show/move virtual cursor on the page
        await executeJS(`
          (function() {
            let cursor = document.getElementById('tvbox-cursor');
            if (!cursor) {
              cursor = document.createElement('div');
              cursor.id = 'tvbox-cursor';
              cursor.style.cssText = \`
                position: fixed;
                width: 30px;
                height: 30px;
                background: rgba(255, 50, 50, 0.95);
                border: 4px solid white;
                border-radius: 50%;
                pointer-events: none;
                z-index: 2147483647;
                transform: translate(-50%, -50%);
                box-shadow: 0 0 30px rgba(255, 50, 50, 0.8), 0 0 10px white;
                transition: left 0.03s, top 0.03s;
              \`;
              document.body.appendChild(cursor);
            }
            // Make sure cursor is always on top
            cursor.style.zIndex = '2147483647';
            document.body.appendChild(cursor);
            cursor.style.left = '${command.x}px';
            cursor.style.top = '${command.y}px';
            cursor.style.display = 'block';

            // Hide cursor after 3 seconds of no movement
            clearTimeout(window.tvboxCursorTimeout);
            window.tvboxCursorTimeout = setTimeout(() => {
              cursor.style.display = 'none';
            }, 3000);
          })()
        `);

        // Also dispatch native mouse move
        try {
          await sendCDP("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: command.x,
            y: command.y
          });
        } catch (e) {
          // Input domain may not be available
        }
        break;

      case "mouse_click":
        // Visual click feedback and actual click
        await executeJS(`
          (function() {
            const cursor = document.getElementById('tvbox-cursor');
            if (cursor) {
              cursor.style.transform = 'translate(-50%, -50%) scale(0.8)';
              setTimeout(() => {
                cursor.style.transform = 'translate(-50%, -50%) scale(1)';
              }, 100);
            }

            // Click the element at cursor position
            const x = ${command.x};
            const y = ${command.y};
            const el = document.elementFromPoint(x, y);
            if (el) {
              el.click();
              if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.focus();
              }
            }
          })()
        `);
        break;

      case "scroll":
        await sendCDP("Input.dispatchMouseEvent", {
          type: "mouseWheel",
          x: 500,
          y: 500,
          deltaX: command.deltaX || 0,
          deltaY: command.deltaY || 0
        });
        break;

      case "volume_up":
        await sendKey("VolumeUp");
        break;

      case "volume_down":
        await sendKey("VolumeDown");
        break;

      case "volume_mute":
        await sendKey("VolumeMute");
        break;

      case "play_pause":
        // Try multiple methods to play/pause
        await executeJS(`
          (function() {
            // 1. Try HTML5 video element
            const video = document.querySelector('video');
            if (video) {
              if (video.paused) {
                video.play();
              } else {
                video.pause();
              }
              return 'video';
            }

            // 2. Try common play button selectors
            const playSelectors = [
              '.play-button', '.playButton', '[class*="play-btn"]', '[class*="playBtn"]',
              'button[aria-label="Play"]', 'button[aria-label="play"]',
              'button[title="Play"]', '[data-testid="play-button"]',
              '.vjs-big-play-button', '.ytp-large-play-button',
              '.jw-icon-playback', '.plyr__control--play',
              '[class*="PlayButton"]', '[class*="play-icon"]',
              '.icon-play', '.fa-play', '[class*="play"][class*="button"]'
            ];

            for (const sel of playSelectors) {
              const btn = document.querySelector(sel);
              if (btn) {
                btn.click();
                return 'button';
              }
            }

            // 3. Click center of any video container
            const containers = document.querySelectorAll('[class*="player"], [class*="video"], .plyr, .video-js');
            for (const container of containers) {
              container.click();
              return 'container';
            }

            return 'none';
          })()
        `);

        // Also try media key
        try {
          await sendKey("MediaPlayPause");
        } catch (e) {}
        break;

      case "play_video":
        // Remove ad overlays and play video
        await executeJS(`
          (function() {
            console.log('Attempting to play video...');

            // 1. BLOCK POPUPS - override window.open
            window.open = function() { console.log('Blocked popup'); return null; };

            // 2. Remove invisible overlay elements (ad click hijackers)
            document.querySelectorAll('*').forEach(el => {
              const style = window.getComputedStyle(el);
              const rect = el.getBoundingClientRect();

              // Remove elements that are:
              // - Covering large areas
              // - Transparent or nearly transparent
              // - Have high z-index
              // - Are not video elements
              if (rect.width > 100 && rect.height > 100) {
                const opacity = parseFloat(style.opacity);
                const bg = style.backgroundColor;
                const isTransparent = opacity < 0.1 || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
                const isOverlay = style.position === 'absolute' || style.position === 'fixed';
                const hasHighZ = parseInt(style.zIndex) > 10;

                if (isTransparent && isOverlay && hasHighZ && !el.querySelector('video') && el.tagName !== 'VIDEO') {
                  el.remove();
                  console.log('Removed invisible overlay');
                }
              }
            });

            // 3. Remove common ad overlay classes
            const adOverlaySelectors = [
              '[class*="overlay"]', '[class*="Overlay"]',
              '[class*="blocker"]', '[class*="Blocker"]',
              '[class*="preroll"]', '[class*="Preroll"]',
              '[class*="ad-layer"]', '[class*="adLayer"]',
              '[class*="click-trap"]', '[class*="clickTrap"]',
              'div[style*="z-index"][style*="position: absolute"]',
              'a[target="_blank"][style*="position"]'
            ];

            adOverlaySelectors.forEach(sel => {
              document.querySelectorAll(sel).forEach(el => {
                if (!el.querySelector('video') && !el.classList.contains('plyr') &&
                    !el.classList.contains('player') && el.tagName !== 'VIDEO') {
                  const rect = el.getBoundingClientRect();
                  if (rect.width > 200 && rect.height > 200) {
                    el.remove();
                    console.log('Removed ad overlay:', sel);
                  }
                }
              });
            });

            // 4. Remove links covering video area
            document.querySelectorAll('a').forEach(a => {
              const rect = a.getBoundingClientRect();
              const style = window.getComputedStyle(a);
              if (rect.width > 300 && rect.height > 200 &&
                  (style.position === 'absolute' || style.position === 'fixed')) {
                a.remove();
                console.log('Removed covering link');
              }
            });

            // 5. Find and play video
            const video = document.querySelector('video');
            if (video) {
              // Remove any overlays directly on video parent
              const parent = video.parentElement;
              if (parent) {
                parent.querySelectorAll('a, div[style*="position"]').forEach(el => {
                  if (el !== video && !el.contains(video)) {
                    el.style.pointerEvents = 'none';
                  }
                });
              }

              video.play().then(() => {
                console.log('Video playing');
              }).catch(e => {
                console.log('Autoplay blocked, clicking video');
                video.click();
                video.play().catch(() => {});
              });
              return 'playing';
            }

            // 6. Try clicking play buttons
            const playSelectors = [
              '.plyr__control--play', '.vjs-big-play-button', '.ytp-large-play-button',
              '[class*="play-btn"]', '[class*="playBtn"]', '[class*="PlayButton"]',
              'button[aria-label*="Play"]', 'button[aria-label*="play"]',
              '.jw-icon-playback', '[data-plyr="play"]'
            ];

            for (const sel of playSelectors) {
              const btn = document.querySelector(sel);
              if (btn) {
                btn.click();
                console.log('Clicked play button:', sel);
                return 'clicked';
              }
            }

            return 'no-video-found';
          })()
        `);
        break;

      case "fullscreen":
        await sendKey("f");
        break;

      case "refresh":
        await sendCDP("Page.reload");
        break;

      case "get_status":
        const status = await getStatus();
        return { type: "status", ...status };

      default:
        console.log("Unknown command:", command.type);
    }

    return { type: "ok" };
  } catch (err) {
    console.error("Command error:", err.message);
    return { type: "error", message: err.message };
  }
}

async function sendKey(key) {
  const keyMap = {
    up: { key: "ArrowUp", code: "ArrowUp", keyCode: 38, text: "" },
    down: { key: "ArrowDown", code: "ArrowDown", keyCode: 40, text: "" },
    left: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37, text: "" },
    right: { key: "ArrowRight", code: "ArrowRight", keyCode: 39, text: "" },
    Enter: { key: "Enter", code: "Enter", keyCode: 13, text: "\r" },
    Escape: { key: "Escape", code: "Escape", keyCode: 27, text: "" },
    Backspace: { key: "Backspace", code: "Backspace", keyCode: 8, text: "" },
    Tab: { key: "Tab", code: "Tab", keyCode: 9, text: "" },
    Space: { key: " ", code: "Space", keyCode: 32, text: " " },
    f: { key: "f", code: "KeyF", keyCode: 70, text: "f" }
  };

  const keyInfo = keyMap[key] || { key, code: key, keyCode: 0, text: key };

  try {
    // Try using Runtime.evaluate to dispatch key event via JavaScript
    // This is more reliable than Input.dispatchKeyEvent for some browsers
    await sendCDP("Runtime.evaluate", {
      expression: `
        (function() {
          const key = "${keyInfo.key}";
          const code = "${keyInfo.code}";
          const keyCode = ${keyInfo.keyCode};

          const target = document.activeElement || document.body;

          const keydownEvent = new KeyboardEvent('keydown', {
            key: key,
            code: code,
            keyCode: keyCode,
            which: keyCode,
            bubbles: true,
            cancelable: true
          });
          target.dispatchEvent(keydownEvent);

          const keyupEvent = new KeyboardEvent('keyup', {
            key: key,
            code: code,
            keyCode: keyCode,
            which: keyCode,
            bubbles: true,
            cancelable: true
          });
          target.dispatchEvent(keyupEvent);

          return true;
        })()
      `,
      returnByValue: true
    });
  } catch (e) {
    // Fallback to CDP Input method
    await sendCDP("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: keyInfo.key,
      code: keyInfo.code,
      windowsVirtualKeyCode: keyInfo.keyCode,
      nativeVirtualKeyCode: keyInfo.keyCode
    });

    await sendCDP("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: keyInfo.key,
      code: keyInfo.code,
      windowsVirtualKeyCode: keyInfo.keyCode,
      nativeVirtualKeyCode: keyInfo.keyCode
    });
  }
}

async function typeText(text) {
  for (const char of text) {
    await sendCDP("Input.dispatchKeyEvent", {
      type: "char",
      text: char
    });
  }
}

async function executeJS(code) {
  return sendCDP("Runtime.evaluate", {
    expression: code,
    returnByValue: true
  });
}

async function getStatus() {
  try {
    const result = await executeJS(`
      ({
        view: window.tvbox?.getCurrentView() || 'unknown',
        site: window.tvbox?.getCurrentSite()?.name || null,
        url: window.location.href
      })
    `);
    return result.result?.value || {};
  } catch {
    return { view: "unknown", site: null, url: null };
  }
}

function broadcastToClients(message) {
  const data = JSON.stringify(message);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

/**
 * HTTP Server for serving the remote PWA
 */
const server = http.createServer((req, res) => {
  // Serve files from the remote directory
  let filePath = req.url === "/" ? "/index.html" : req.url;
  filePath = path.join(__dirname, "remote", filePath);

  const extname = path.extname(filePath);
  const contentTypes = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
  };

  const contentType = contentTypes[extname] || "text/plain";

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === "ENOENT") {
        // Serve index.html for SPA routing
        fs.readFile(path.join(__dirname, "remote", "index.html"), (err, content) => {
          if (err) {
            res.writeHead(500);
            res.end("Server error");
          } else {
            res.writeHead(200, { "Content-Type": "text/html" });
            res.end(content);
          }
        });
      } else {
        res.writeHead(500);
        res.end("Server error");
      }
    } else {
      res.writeHead(200, { "Content-Type": contentType });
      res.end(content);
    }
  });
});

/**
 * WebSocket Server for phone remote connections
 */
const wss = new WebSocketServer({ server });

wss.on("connection", (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  console.log(`Remote connected: ${clientIP}`);
  clients.add(ws);

  // Send initial status
  ws.send(
    JSON.stringify({
      type: "connected",
      cdpConnected: cdpConnection?.readyState === WebSocket.OPEN
    })
  );

  ws.on("message", async (data) => {
    try {
      const command = JSON.parse(data.toString());
      const response = await handleRemoteCommand(command);
      ws.send(JSON.stringify(response));
    } catch (err) {
      ws.send(JSON.stringify({ type: "error", message: err.message }));
    }
  });

  ws.on("close", () => {
    console.log(`Remote disconnected: ${clientIP}`);
    clients.delete(ws);
  });

  ws.on("error", (err) => {
    console.error("WebSocket error:", err.message);
    clients.delete(ws);
  });
});

// Start server
server.listen(CONFIG.port, "0.0.0.0", () => {
  console.log(`
╔════════════════════════════════════════════╗
║           TV Box Controller                ║
╠════════════════════════════════════════════╣
║  Remote URL: http://<pi-ip>:${CONFIG.port}        ║
║  CDP Port:   ${CONFIG.cdpPort}                        ║
╚════════════════════════════════════════════╝
  `);

  // Start CDP connection
  connectToCDP();
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\nShutting down...");
  wss.close();
  server.close();
  if (cdpConnection) cdpConnection.close();
  process.exit(0);
});

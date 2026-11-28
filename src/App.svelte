<script>
  import { sites, categories } from "./sites.js";
  import SiteWrapper from "./lib/SiteWrapper.svelte";

  const COLS = 4;
  let focusIndex = $state(0);
  let currentView = $state("launcher"); // "launcher" or "site"
  let currentSite = $state(null);
  let showClock = $state(true);

  // Current time for clock display
  let time = $state(new Date());
  $effect(() => {
    const interval = setInterval(() => {
      time = new Date();
    }, 1000);
    return () => clearInterval(interval);
  });

  function formatTime(date) {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
  }

  function formatDate(date) {
    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric"
    });
  }

  function handleKeydown(e) {
    if (currentView === "site") {
      // In site view, only Home key returns to launcher
      if (e.key === "Home" || e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        closeSite();
      }
      return;
    }

    // Launcher navigation
    switch (e.key) {
      case "ArrowRight":
        focusIndex = Math.min(focusIndex + 1, sites.length - 1);
        break;
      case "ArrowLeft":
        focusIndex = Math.max(focusIndex - 1, 0);
        break;
      case "ArrowDown":
        focusIndex = Math.min(focusIndex + COLS, sites.length - 1);
        break;
      case "ArrowUp":
        focusIndex = Math.max(focusIndex - COLS, 0);
        break;
      case "Enter":
      case " ":
        openSite(sites[focusIndex]);
        break;
    }
  }

  function openSite(site) {
    currentSite = site;
    currentView = "site";
  }

  function closeSite() {
    currentSite = null;
    currentView = "launcher";
  }

  // Expose control API for the Node controller
  if (typeof window !== "undefined") {
    window.tvbox = {
      navigate: (direction) => {
        const keyMap = {
          up: "ArrowUp",
          down: "ArrowDown",
          left: "ArrowLeft",
          right: "ArrowRight"
        };
        if (keyMap[direction]) {
          handleKeydown({ key: keyMap[direction], preventDefault: () => {} });
        }
      },
      select: () => handleKeydown({ key: "Enter", preventDefault: () => {} }),
      back: () => closeSite(),
      home: () => closeSite(),
      getCurrentView: () => currentView,
      getCurrentSite: () => currentSite,
      openSiteByIndex: (index) => {
        if (index >= 0 && index < sites.length) {
          openSite(sites[index]);
        }
      },
      openSiteById: (id) => {
        const site = sites.find(s => s.id === id);
        if (site) openSite(site);
      }
    };
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if currentView === "launcher"}
  <div class="launcher">
    <header class="header">
      <div class="logo">
        <span class="logo-icon">📺</span>
        <span class="logo-text">TV Box</span>
      </div>
      {#if showClock}
        <div class="clock">
          <div class="time">{formatTime(time)}</div>
          <div class="date">{formatDate(time)}</div>
        </div>
      {/if}
    </header>

    <main class="grid">
      {#each sites as site, i}
        <button
          class="tile"
          class:focused={i === focusIndex}
          style="background: {site.gradient}; --glow-color: {site.color}"
          onclick={() => openSite(site)}
          onmouseenter={() => focusIndex = i}
        >
          <div class="tile-icon">{site.icon}</div>
          <div class="tile-name">{site.name}</div>
          <div class="tile-shine"></div>
        </button>
      {/each}
    </main>

    <footer class="footer">
      <div class="hint">
        <span class="key">↑↓←→</span> Navigate
        <span class="separator">•</span>
        <span class="key">Enter</span> Select
      </div>
      <div class="status">
        <span class="status-dot"></span>
        Remote Connected
      </div>
    </footer>
  </div>
{:else}
  <SiteWrapper {currentSite} onClose={closeSite} />
{/if}

<style>
  /* Launcher Container */
  .launcher {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background: linear-gradient(180deg, #0a0a0f 0%, #12121a 50%, #0a0a0f 100%);
    padding: var(--safe-area-y) var(--safe-area-x);
  }

  /* Header */
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 2rem;
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .logo-icon {
    font-size: var(--font-size-xl);
  }

  .logo-text {
    font-size: var(--font-size-lg);
    font-weight: 700;
    background: linear-gradient(135deg, #fff 0%, #a0a0b0 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .clock {
    text-align: right;
  }

  .time {
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--text-primary);
  }

  .date {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
  }

  /* Grid */
  .grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 2rem;
    flex: 1;
    align-content: center;
    padding: 2rem 0;
  }

  /* Tiles */
  .tile {
    position: relative;
    aspect-ratio: 16 / 10;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    border: none;
    border-radius: 1.5rem;
    cursor: pointer;
    transition: all var(--transition-normal);
    overflow: hidden;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  }

  .tile::before {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.1) 0%,
      transparent 50%,
      rgba(0, 0, 0, 0.2) 100%
    );
    pointer-events: none;
  }

  .tile-shine {
    position: absolute;
    top: -50%;
    left: -50%;
    width: 200%;
    height: 200%;
    background: radial-gradient(
      circle at center,
      rgba(255, 255, 255, 0.15) 0%,
      transparent 50%
    );
    opacity: 0;
    transition: opacity var(--transition-normal);
    pointer-events: none;
  }

  .tile.focused {
    transform: scale(1.08);
    box-shadow:
      0 0 0 4px rgba(255, 255, 255, 0.9),
      0 0 60px var(--glow-color),
      0 20px 60px rgba(0, 0, 0, 0.6);
    z-index: 10;
  }

  .tile.focused .tile-shine {
    opacity: 1;
  }

  .tile-icon {
    font-size: 4rem;
    filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.3));
  }

  .tile-name {
    font-size: var(--font-size-md);
    font-weight: 600;
    color: white;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  }

  /* Footer */
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 2rem;
  }

  .hint {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
  }

  .key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.25rem 0.75rem;
    background: var(--bg-secondary);
    border-radius: 0.5rem;
    font-family: monospace;
    color: var(--text-primary);
  }

  .separator {
    color: var(--text-secondary);
    opacity: 0.5;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
  }

  .status-dot {
    width: 10px;
    height: 10px;
    background: var(--success);
    border-radius: 50%;
    animation: pulse 2s infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }

  /* Responsive adjustments for different TV sizes */
  @media (max-width: 1280px) {
    .grid {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  @media (min-width: 2560px) {
    :root {
      --font-size-xs: 1.5rem;
      --font-size-sm: 1.75rem;
      --font-size-md: 2.5rem;
      --font-size-lg: 3rem;
      --font-size-xl: 4rem;
    }

    .tile-icon {
      font-size: 5rem;
    }

    .grid {
      gap: 3rem;
    }
  }
</style>

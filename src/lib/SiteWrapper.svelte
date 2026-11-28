<script>
  import { siteTweaks } from "./siteTweaks.js";

  let { currentSite, onClose } = $props();

  let showOverlay = $state(true);
  let overlayTimeout = $state(null);

  // Auto-hide overlay after 3 seconds
  $effect(() => {
    if (showOverlay) {
      overlayTimeout = setTimeout(() => {
        showOverlay = false;
      }, 3000);
    }
    return () => {
      if (overlayTimeout) clearTimeout(overlayTimeout);
    };
  });

  function toggleOverlay() {
    showOverlay = !showOverlay;
  }

  function handleKeydown(e) {
    // Show overlay on any key press
    if (!showOverlay) {
      showOverlay = true;
    }
  }

  // Navigate to the site directly (not iframe)
  $effect(() => {
    if (currentSite?.url) {
      // Store return info in sessionStorage so we can come back
      sessionStorage.setItem('tvbox_return', 'true');
      window.location.href = currentSite.url;
    }
  });

  // Expose wrapper API for controller
  if (typeof window !== "undefined") {
    window.tvboxWrapper = {
      showOverlay: () => { showOverlay = true; },
      hideOverlay: () => { showOverlay = false; },
      toggleOverlay,
      goBack: onClose,
      getCurrentUrl: () => currentSite?.url
    };
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- This component now redirects, so we show a loading state briefly -->
<div class="wrapper">
  <div class="loading">
    <div class="loading-spinner"></div>
    <div class="loading-text">Opening {currentSite?.name}...</div>
  </div>
</div>

<style>
  .wrapper {
    position: fixed;
    inset: 0;
    background: var(--bg-primary, #0a0a0f);
    z-index: 100;
  }

  .loading {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2rem;
  }

  .loading-spinner {
    width: 80px;
    height: 80px;
    border: 6px solid #1a1a2e;
    border-top-color: #6366f1;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .loading-text {
    font-size: 2rem;
    color: #a0a0b0;
  }
</style>

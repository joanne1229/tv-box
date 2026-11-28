/**
 * Per-site CSS/JS tweaks to make streaming sites more TV-friendly
 * These get injected into the iframe when the site loads
 * Note: Many sites block iframe embedding - tweaks may need to be
 * applied via the CDP controller instead
 */

export const siteTweaks = {
  youtube: {
    css: `
      /* Hide YouTube header for cleaner TV experience */
      #masthead-container { display: none !important; }

      /* Make video player take more space */
      .ytd-watch-flexy[theater] { --ytd-watch-flexy-min-player-height: 100vh !important; }

      /* Larger fonts for TV */
      ytd-video-renderer #video-title,
      ytd-rich-item-renderer #video-title {
        font-size: 1.5rem !important;
        line-height: 1.3 !important;
      }

      /* Better focus indicators */
      a:focus, button:focus {
        outline: 4px solid #fff !important;
        outline-offset: 4px !important;
      }
    `,
    js: `
      // Auto-enable theater mode
      setTimeout(() => {
        const theaterBtn = document.querySelector('.ytp-size-button');
        if (theaterBtn) theaterBtn.click();
      }, 2000);
    `
  },

  netflix: {
    css: `
      /* Larger text for TV viewing */
      .title-card .fallback-text {
        font-size: 1.25rem !important;
      }

      /* Better focus states */
      .slider-item:focus-within {
        outline: 4px solid #fff !important;
        outline-offset: 4px !important;
        transform: scale(1.1) !important;
      }
    `,
    js: ``
  },

  twitch: {
    css: `
      /* Hide top nav for cleaner experience */
      nav[aria-label="Top Navigation"] { display: none !important; }

      /* Larger stream titles */
      h2[data-a-target="stream-title"] {
        font-size: 1.75rem !important;
      }

      /* Better focus */
      a:focus, button:focus {
        outline: 4px solid #9146ff !important;
        outline-offset: 4px !important;
      }
    `,
    js: `
      // Auto-enable theater mode
      setTimeout(() => {
        const theaterBtn = document.querySelector('[data-a-target="player-theatre-mode-button"]');
        if (theaterBtn) theaterBtn.click();
      }, 2000);
    `
  },

  spotify: {
    css: `
      /* Larger album art and text */
      .cover-art { min-width: 200px !important; }

      .tracklist-name {
        font-size: 1.25rem !important;
      }

      /* Better focus */
      a:focus, button:focus {
        outline: 4px solid #1db954 !important;
        outline-offset: 4px !important;
      }
    `,
    js: ``
  },

  hydrahd: {
    css: `
      /* TV-friendly adjustments */
      body { font-size: 1.25rem !important; }

      /* Larger movie posters on hover */
      .movie-card:hover, .movie-card:focus-within {
        transform: scale(1.08) !important;
        z-index: 100 !important;
      }

      a:focus, button:focus {
        outline: 4px solid #5b2ee6 !important;
        outline-offset: 4px !important;
      }
    `,
    js: ``
  },

  aether: {
    css: `
      body { font-size: 1.25rem !important; }

      a:focus, button:focus {
        outline: 4px solid #2563eb !important;
        outline-offset: 4px !important;
      }
    `,
    js: ``
  },

  miruro: {
    css: `
      /* Anime site TV adjustments */
      body { font-size: 1.25rem !important; }

      /* Better card focus */
      .anime-card:hover, .anime-card:focus-within {
        transform: scale(1.08) !important;
        z-index: 100 !important;
      }

      a:focus, button:focus {
        outline: 4px solid #f97316 !important;
        outline-offset: 4px !important;
      }
    `,
    js: ``
  },

  plex: {
    css: `
      /* TV-optimized Plex */
      body { font-size: 1.25rem !important; }

      .MetadataPosterCard-title {
        font-size: 1.25rem !important;
      }

      a:focus, button:focus {
        outline: 4px solid #e5a00d !important;
        outline-offset: 4px !important;
      }
    `,
    js: ``
  }
};

/**
 * Common TV-friendly CSS that can be applied to any site
 */
export const commonTweaks = {
  css: `
    /* Better readability on TV */
    * {
      -webkit-font-smoothing: antialiased !important;
      -moz-osx-font-smoothing: grayscale !important;
    }

    /* Minimum font size for TV viewing */
    body, p, span, div {
      font-size: max(inherit, 16px) !important;
    }

    /* Universal focus indicator */
    *:focus {
      outline: 3px solid rgba(255, 255, 255, 0.8) !important;
      outline-offset: 3px !important;
    }

    /* Hide scrollbars for cleaner look */
    ::-webkit-scrollbar {
      width: 8px !important;
      height: 8px !important;
    }

    ::-webkit-scrollbar-track {
      background: rgba(0, 0, 0, 0.3) !important;
    }

    ::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.3) !important;
      border-radius: 4px !important;
    }

    /* Smooth scrolling */
    html {
      scroll-behavior: smooth !important;
    }
  `,
  js: `
    // Add keyboard navigation hints
    console.log('[TV Box] Site loaded with TV tweaks');
  `
};

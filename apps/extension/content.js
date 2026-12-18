(function () {
  const host = location.hostname.toLowerCase();
  let lastCheckedUrl = '';

  function safeQueryHide(selectors) {
    for (const sel of selectors) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          el.style.display = 'none';
        });
      } catch {
        // Ignore unsupported selectors (e.g., :has() on older browsers)
      }
    }
  }

  function hideShortsAndReels() {
    const isShortPath =
      (host.includes('youtube.com') && location.pathname.startsWith('/shorts')) ||
      (host.includes('instagram.com') && location.pathname.startsWith('/reels')) ||
      (host.includes('facebook.com') && location.pathname.startsWith('/reel'));

    if (isShortPath && location.href !== lastCheckedUrl) {
      lastCheckedUrl = location.href;
      chrome.runtime.sendMessage({ type: 'CHECK_PAGE', url: location.href, text: document.title });
    }

    if (host.includes('youtube.com')) {
      safeQueryHide([
        'ytd-rich-section-renderer:has([title*="Shorts"])',
        'ytd-reel-shelf-renderer',
        'a[title="Shorts"]',
        'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
      ]);
    }

    if (host.includes('instagram.com')) {
      safeQueryHide(['a[href*="/reels"]']);
    }

    if (host.includes('facebook.com')) {
      safeQueryHide(['a[href*="/reel"]']);
    }
  }

  chrome.runtime.sendMessage({ type: 'GET_SHORTS_STATUS' }, (res) => {
    if (chrome.runtime.lastError || !res?.shortsEnabled) return;
    hideShortsAndReels();
    let timer = null;
    const observer = new MutationObserver(() => {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        hideShortsAndReels();
      }, 250);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });

  // Keyword & title scan
  const snippet = `${document.title} ${(document.body?.innerText || '').slice(0, 1200)}`;
  chrome.runtime.sendMessage({ type: 'CHECK_PAGE', url: location.href, text: snippet });
})();

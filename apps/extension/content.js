(function () {
  const host = location.hostname.toLowerCase();

  function hideShortsAndReels() {
    if (host.includes('youtube.com')) {
      if (location.pathname.startsWith('/shorts')) {
        chrome.runtime.sendMessage({ type: 'CHECK_PAGE', url: location.href, text: document.title });
      }
      const selectors = [
        'ytd-rich-section-renderer:has([title*="Shorts"])',
        'ytd-reel-shelf-renderer',
        'a[title="Shorts"]',
        'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
      ];
      for (const sel of selectors) {
        document.querySelectorAll(sel).forEach((el) => {
          el.style.display = 'none';
        });
      }
    }

    if (host.includes('instagram.com')) {
      document.querySelectorAll('a[href*="/reels"]').forEach((el) => {
        el.style.display = 'none';
      });
    }

    if (host.includes('facebook.com')) {
      document.querySelectorAll('a[href*="/reel"]').forEach((el) => {
        el.style.display = 'none';
      });
    }
  }

  chrome.runtime.sendMessage({ type: 'GET_SHORTS_STATUS' }, (res) => {
    if (chrome.runtime.lastError || !res?.shortsEnabled) return;
    hideShortsAndReels();
    const observer = new MutationObserver(() => hideShortsAndReels());
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });

  // Keyword & title scan
  const snippet = `${document.title} ${(document.body?.innerText || '').slice(0, 1200)}`;
  chrome.runtime.sendMessage({ type: 'CHECK_PAGE', url: location.href, text: snippet });
})();

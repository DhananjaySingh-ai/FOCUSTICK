const API_BASE = 'http://127.0.0.1:47821';
let lastDomain = null;

async function callApi(path, method = 'GET', body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

async function evaluateAndEnforce(tabId, url, pageText = '') {
  if (!url || !url.startsWith('http')) return;
  try {
    const result = await callApi('/api/blocker/evaluate', 'POST', {
      platform: 'extension',
      target: url,
      pageText,
    });
    if (result.blocked) {
      const blockedUrl =
        chrome.runtime.getURL('blocked.html') +
        `?reason=${encodeURIComponent(result.reason || 'Blocked by FocusTick')}&target=${encodeURIComponent(url)}`;
      await chrome.tabs.update(tabId, { url: blockedUrl });
    }
  } catch {
    // FocusTick desktop/server might not be running yet; fail open silently
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    const targetUrl = changeInfo.url || tab.url;
    if (targetUrl) void evaluateAndEnforce(tabId, targetUrl, tab.title || '');
  }
});

chrome.alarms.create('focustick-usage-tick', { periodInMinutes: 0.25 }); // 15s

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'focustick-usage-tick') return;
  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!activeTab?.url || !activeTab.url.startsWith('http')) return;

  try {
    const hostname = new URL(activeTab.url).hostname.replace(/^www\./, '');
    const isNewLaunch = lastDomain !== hostname;
    lastDomain = hostname;
    await callApi('/api/usage/record', 'POST', {
      platform: 'extension',
      target: hostname,
      displayName: hostname,
      addSeconds: 15,
      addLaunches: isNewLaunch ? 1 : 0,
    });
    await evaluateAndEnforce(activeTab.id, activeTab.url, activeTab.title || '');
  } catch {
    // Ignore offline errors
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'CHECK_PAGE') {
    if (sender.tab?.id && msg.url) {
      void evaluateAndEnforce(sender.tab.id, msg.url, msg.text || '');
    }
    sendResponse({ ok: true });
  } else if (msg?.type === 'GET_SHORTS_STATUS') {
    callApi('/api/snapshot')
      .then((snap) => {
        const shortsEnabled = (snap.blockRules || []).some(
          (r) => r.enabled && r.type === 'shorts_reels'
        );
        sendResponse({ shortsEnabled });
      })
      .catch(() => sendResponse({ shortsEnabled: false }));
    return true;
  }
  return false;
});

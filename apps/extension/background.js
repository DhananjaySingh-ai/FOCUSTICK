const API_BASE = 'http://127.0.0.1:47821';
let memoryLastDomain = null;
let memoryLastTickMs = Date.now();

async function getTickState() {
  if (chrome.storage?.session) {
    const data = await chrome.storage.session.get(['lastDomain', 'lastTickMs']);
    return {
      lastDomain: typeof data.lastDomain === 'string' ? data.lastDomain : null,
      lastTickMs: typeof data.lastTickMs === 'number' ? data.lastTickMs : Date.now(),
    };
  }
  return { lastDomain: memoryLastDomain, lastTickMs: memoryLastTickMs };
}

async function setTickState(lastDomain, lastTickMs) {
  memoryLastDomain = lastDomain;
  memoryLastTickMs = lastTickMs;
  if (chrome.storage?.session) {
    await chrome.storage.session.set({ lastDomain, lastTickMs });
  }
}

async function callApi(path, method = 'GET', body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`API ${method} ${path} failed with HTTP ${res.status}`);
  }
  return res.json();
}

async function evaluateAndEnforce(tabId, url, pageText = '') {
  if (!url || !url.startsWith('http')) return;
  try {
    const result = await callApi('/api/blocker/evaluate', 'POST', {
      platform: 'extension',
      target: url,
      pageText: String(pageText).slice(0, 2000),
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

// MV3 minimum alarm period is 0.5 minutes (30s) in packed Chrome 120+ extensions
chrome.alarms.create('focustick-usage-tick', { periodInMinutes: 0.5 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'focustick-usage-tick') return;
  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!activeTab?.url || !activeTab.url.startsWith('http')) return;

  try {
    const nowMs = Date.now();
    const { lastDomain, lastTickMs } = await getTickState();
    const hostname = new URL(activeTab.url).hostname.replace(/^www\./, '');
    const isNewLaunch = lastDomain !== hostname;
    const elapsedSeconds = Math.max(1, Math.min(120, Math.round((nowMs - lastTickMs) / 1000)));
    await setTickState(hostname, nowMs);

    await callApi('/api/usage/record', 'POST', {
      platform: 'extension',
      target: hostname,
      displayName: hostname,
      addSeconds: elapsedSeconds,
      addLaunches: isNewLaunch ? 1 : 0,
    });
    await evaluateAndEnforce(activeTab.id, activeTab.url, activeTab.title || '');
  } catch {
    // Ignore offline errors
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'CHECK_PAGE') {
    if (sender.tab?.id && typeof msg.url === 'string') {
      void evaluateAndEnforce(sender.tab.id, msg.url, typeof msg.text === 'string' ? msg.text : '');
    }
    sendResponse({ ok: true });
  } else if (msg?.type === 'GET_SHORTS_STATUS') {
    callApi('/api/extension/status')
      .then((status) => {
        sendResponse({ shortsEnabled: Boolean(status.shortsEnabled) });
      })
      .catch(() => sendResponse({ shortsEnabled: false }));
    return true;
  }
  return false;
});

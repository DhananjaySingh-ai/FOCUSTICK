import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { ValidationError, type FocusTickStore } from './store.js';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

class PayloadTooLargeError extends Error {
  readonly status = 413;
  constructor() {
    super('Request body exceeds 1 MB limit');
    this.name = 'PayloadTooLargeError';
  }
}

function isAllowedHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const match = /^(127\.0\.0\.1|localhost)(?::(\d{1,5}))?$/i.exec(hostHeader.trim());
  if (!match) return false;
  if (match[2] !== undefined) {
    const port = Number(match[2]);
    return port >= 1 && port <= 65535;
  }
  return true;
}

function isAllowedOrigin(origin: string | undefined, secFetchSite: string | undefined): boolean {
  if (!origin) return true; // Local CLI, Android, curl, Electron main
  if (origin === 'null') {
    // Allow Electron file:// renderer, block cross-site sandboxed iframes
    return secFetchSite !== 'cross-site';
  }
  if (/^(chrome-extension|moz-extension):\/\/[a-z0-9-]+$/i.test(origin)) return true;
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    );
  } catch {
    return false;
  }
}

function baseHeaders(origin: string | undefined, allowedOrigin: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin && allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET,POST,PATCH,DELETE,OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
  }
  return headers;
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  origin: string | undefined,
  allowedOrigin: boolean,
  closeConnection = false
): void {
  const headers = baseHeaders(origin, allowedOrigin);
  if (closeConnection) headers.Connection = 'close';
  res.writeHead(status, headers);
  if (status === 204) {
    res.end();
    return;
  }
  res.end(JSON.stringify(body));
}

function decodeId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new ValidationError('Invalid URL encoding in resource ID');
  }
}

async function readBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const contentLen = Number(req.headers['content-length']);
  if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
    req.resume();
    throw new PayloadTooLargeError();
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      req.resume();
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {} as T;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('JSON body must be an object');
  }
  return parsed as T;
}

export function createFocusTickServer(store: FocusTickStore): http.Server {
  return http.createServer(async (req, res) => {
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : undefined;
    if (!isAllowedHost(hostHeader)) {
      sendJson(res, 403, { error: 'Forbidden host header' }, undefined, false);
      return;
    }

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const secFetchSite =
      typeof req.headers['sec-fetch-site'] === 'string' ? req.headers['sec-fetch-site'] : undefined;
    const allowedOrigin = isAllowedOrigin(origin, secFetchSite);

    if (!allowedOrigin) {
      sendJson(res, 403, { error: 'Forbidden origin' }, undefined, false);
      return;
    }

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {}, origin, allowedOrigin);
      return;
    }

    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { error: 'Malformed request URL' }, origin, allowedOrigin);
      return;
    }
    const pathname = url.pathname;
    const method = req.method ?? 'GET';

    try {
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(
          res,
          200,
          { ok: true, service: 'focustick-server', time: new Date().toISOString() },
          origin,
          allowedOrigin
        );
        return;
      }

      if (method === 'GET' && pathname === '/api/extension/status') {
        sendJson(res, 200, store.getExtensionStatus(), origin, allowedOrigin);
        return;
      }

      if (method === 'GET' && pathname === '/api/snapshot') {
        sendJson(res, 200, store.getSnapshot(), origin, allowedOrigin);
        return;
      }

      // Lists
      if (method === 'POST' && pathname === '/api/lists') {
        const body = await readBody<{ name: string; color?: string; folderName?: string }>(req);
        sendJson(res, 201, store.createList(body), origin, allowedOrigin);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/lists/')) {
        const id = decodeId(pathname.slice('/api/lists/'.length));
        const deleted = store.deleteList(id);
        sendJson(res, deleted ? 200 : 400, { ok: deleted }, origin, allowedOrigin);
        return;
      }

      // Tasks
      if (method === 'POST' && pathname === '/api/tasks') {
        const body = await readBody<Parameters<FocusTickStore['createTask']>[0]>(req);
        sendJson(res, 201, store.createTask(body), origin, allowedOrigin);
        return;
      }

      if (method === 'PATCH' && pathname.startsWith('/api/tasks/')) {
        const id = decodeId(pathname.slice('/api/tasks/'.length));
        const body = await readBody<Record<string, unknown>>(req);
        const updated = store.updateTask(id, body);
        if (!updated) {
          sendJson(res, 404, { error: 'Task not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, updated, origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/toggle') && pathname.startsWith('/api/tasks/')) {
        const id = decodeId(pathname.slice('/api/tasks/'.length, -'/toggle'.length));
        const result = store.toggleTask(id);
        if (!result) {
          sendJson(res, 404, { error: 'Task not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, result, origin, allowedOrigin);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/tasks/')) {
        const id = decodeId(pathname.slice('/api/tasks/'.length));
        const deleted = store.deleteTask(id);
        sendJson(
          res,
          deleted ? 200 : 404,
          deleted ? { ok: true } : { ok: false, error: 'Task not found' },
          origin,
          allowedOrigin
        );
        return;
      }

      // Habits
      if (method === 'POST' && pathname === '/api/habits') {
        const body = await readBody<Parameters<FocusTickStore['createHabit']>[0]>(req);
        sendJson(res, 201, store.createHabit(body), origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/checkin') && pathname.startsWith('/api/habits/')) {
        const id = decodeId(pathname.slice('/api/habits/'.length, -'/checkin'.length));
        const body = await readBody<{ dateKey: string; delta?: number }>(req);
        const habit = store.checkInHabit(id, body.dateKey, body.delta ?? 1);
        if (!habit) {
          sendJson(res, 404, { error: 'Habit not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, habit, origin, allowedOrigin);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/habits/')) {
        const id = decodeId(pathname.slice('/api/habits/'.length));
        const deleted = store.deleteHabit(id);
        sendJson(
          res,
          deleted ? 200 : 404,
          deleted ? { ok: true } : { ok: false, error: 'Habit not found' },
          origin,
          allowedOrigin
        );
        return;
      }

      // Alarms
      if (method === 'POST' && pathname === '/api/alarms') {
        const body = await readBody<Record<string, unknown>>(req);
        sendJson(res, 201, store.createAlarm(body), origin, allowedOrigin);
        return;
      }

      if (method === 'PATCH' && pathname.startsWith('/api/alarms/')) {
        const id = decodeId(pathname.slice('/api/alarms/'.length));
        const body = await readBody<Record<string, unknown>>(req);
        const alarm = store.updateAlarm(id, body);
        if (!alarm) {
          sendJson(res, 404, { error: 'Alarm not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, alarm, origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/snooze') && pathname.startsWith('/api/alarms/')) {
        const id = decodeId(pathname.slice('/api/alarms/'.length, -'/snooze'.length));
        const alarm = store.snoozeAlarm(id);
        if (!alarm) {
          sendJson(res, 404, { error: 'Alarm not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, alarm, origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/dismiss') && pathname.startsWith('/api/alarms/')) {
        const id = decodeId(pathname.slice('/api/alarms/'.length, -'/dismiss'.length));
        const alarm = store.dismissAlarm(id);
        if (!alarm) {
          sendJson(res, 404, { error: 'Alarm not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, alarm, origin, allowedOrigin);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/alarms/')) {
        const id = decodeId(pathname.slice('/api/alarms/'.length));
        const deleted = store.deleteAlarm(id);
        sendJson(
          res,
          deleted ? 200 : 404,
          deleted ? { ok: true } : { ok: false, error: 'Alarm not found' },
          origin,
          allowedOrigin
        );
        return;
      }

      // Pomodoro
      if (method === 'POST' && pathname === '/api/pomodoro/start') {
        const body = await readBody<Parameters<FocusTickStore['startPomodoro']>[0]>(req);
        sendJson(res, 201, store.startPomodoro(body), origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/complete') && pathname.startsWith('/api/pomodoro/')) {
        const id = decodeId(pathname.slice('/api/pomodoro/'.length, -'/complete'.length));
        const body = await readBody<{ completed?: boolean }>(req);
        const session = store.completePomodoro(id, body.completed ?? true);
        if (!session) {
          sendJson(res, 404, { error: 'Session not found' }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, session, origin, allowedOrigin);
        return;
      }

      // Block Rules
      if (method === 'POST' && pathname === '/api/rules') {
        const body = await readBody<Record<string, unknown>>(req);
        sendJson(res, 201, store.createBlockRule(body), origin, allowedOrigin);
        return;
      }

      if (method === 'PATCH' && pathname.startsWith('/api/rules/')) {
        const id = decodeId(pathname.slice('/api/rules/'.length));
        const body = await readBody<Record<string, unknown>>(req);
        const result = store.updateBlockRule(id, body);
        if (!result.ok) {
          sendJson(res, result.status, { error: result.error }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, result.rule, origin, allowedOrigin);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/rules/')) {
        const id = decodeId(pathname.slice('/api/rules/'.length));
        const result = store.deleteBlockRule(id);
        if (!result.ok) {
          sendJson(res, result.status, { error: result.error }, origin, allowedOrigin);
          return;
        }
        sendJson(res, 200, { ok: true }, origin, allowedOrigin);
        return;
      }

      // Strict Mode
      if (method === 'POST' && pathname === '/api/strict-mode/enable') {
        const body = await readBody<Parameters<FocusTickStore['enableStrictMode']>[0]>(req);
        sendJson(res, 200, store.enableStrictMode(body), origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/strict-mode/unlock') {
        const body = await readBody<{ challengeCode?: string }>(req);
        const result = store.unlockStrictMode(body.challengeCode);
        sendJson(
          res,
          result.status,
          { ok: result.ok, error: result.error, state: result.state },
          origin,
          allowedOrigin
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/strict-mode/alarm') {
        const body = await readBody<Record<string, unknown>>(req);
        sendJson(res, 200, store.updateStrictAlarm(body), origin, allowedOrigin);
        return;
      }

      // Usage & Blocker Evaluation
      if (method === 'POST' && pathname === '/api/usage/record') {
        const body = await readBody<Parameters<FocusTickStore['recordUsage']>[0]>(req);
        sendJson(res, 200, store.recordUsage(body), origin, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/blocker/evaluate') {
        const body = await readBody<Parameters<FocusTickStore['evaluateTarget']>[0]>(req);
        sendJson(res, 200, store.evaluateTarget(body), origin, allowedOrigin);
        return;
      }

      // Settings
      if (method === 'PATCH' && pathname === '/api/settings') {
        const body = await readBody<Record<string, unknown>>(req);
        sendJson(res, 200, store.updateSettings(body), origin, allowedOrigin);
        return;
      }

      sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` }, origin, allowedOrigin);
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, err.status, { error: err.message }, origin, allowedOrigin);
        return;
      }
      if (err instanceof PayloadTooLargeError) {
        sendJson(res, err.status, { error: err.message }, origin, allowedOrigin, true);
        return;
      }
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { error: 'Invalid JSON body' }, origin, allowedOrigin);
        return;
      }
      console.error(`[FocusTick API] ${new Date().toISOString()} ${method} ${pathname}`, err);
      sendJson(res, 500, { error: 'Internal server error' }, origin, allowedOrigin);
    }
  });
}

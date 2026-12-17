import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { FocusTickStore } from './store.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

async function readBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return (text ? JSON.parse(text) : {}) as T;
}

export function createFocusTickServer(store: FocusTickStore): http.Server {
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;
    const method = req.method ?? 'GET';

    try {
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, service: 'focustick-server', time: new Date().toISOString() });
        return;
      }

      if (method === 'GET' && pathname === '/api/snapshot') {
        sendJson(res, 200, store.getSnapshot());
        return;
      }

      // Lists
      if (method === 'POST' && pathname === '/api/lists') {
        const body = await readBody<{ name: string; color?: string; folderName?: string }>(req);
        if (!body.name?.trim()) {
          sendJson(res, 400, { error: 'List name is required' });
          return;
        }
        sendJson(res, 201, store.createList(body));
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/lists/')) {
        const id = pathname.slice('/api/lists/'.length);
        const deleted = store.deleteList(id);
        sendJson(res, deleted ? 200 : 400, { ok: deleted });
        return;
      }

      // Tasks
      if (method === 'POST' && pathname === '/api/tasks') {
        const body = await readBody<Parameters<FocusTickStore['createTask']>[0]>(req);
        sendJson(res, 201, store.createTask(body));
        return;
      }

      if (method === 'PATCH' && pathname.startsWith('/api/tasks/')) {
        const id = pathname.slice('/api/tasks/'.length);
        const body = await readBody<Record<string, unknown>>(req);
        const updated = store.updateTask(id, body);
        if (!updated) {
          sendJson(res, 404, { error: 'Task not found' });
          return;
        }
        sendJson(res, 200, updated);
        return;
      }

      if (method === 'POST' && pathname.endsWith('/toggle') && pathname.startsWith('/api/tasks/')) {
        const id = pathname.slice('/api/tasks/'.length, -'/toggle'.length);
        const result = store.toggleTask(id);
        if (!result) {
          sendJson(res, 404, { error: 'Task not found' });
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/tasks/')) {
        const id = pathname.slice('/api/tasks/'.length);
        sendJson(res, store.deleteTask(id) ? 200 : 404, { ok: true });
        return;
      }

      // Habits
      if (method === 'POST' && pathname === '/api/habits') {
        const body = await readBody<Parameters<FocusTickStore['createHabit']>[0]>(req);
        if (!body.name?.trim()) {
          sendJson(res, 400, { error: 'Habit name is required' });
          return;
        }
        sendJson(res, 201, store.createHabit(body));
        return;
      }

      if (method === 'POST' && pathname.endsWith('/checkin') && pathname.startsWith('/api/habits/')) {
        const id = pathname.slice('/api/habits/'.length, -'/checkin'.length);
        const body = await readBody<{ dateKey: string; delta?: number }>(req);
        const habit = store.checkInHabit(id, body.dateKey, body.delta ?? 1);
        if (!habit) {
          sendJson(res, 404, { error: 'Habit not found' });
          return;
        }
        sendJson(res, 200, habit);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/habits/')) {
        const id = pathname.slice('/api/habits/'.length);
        sendJson(res, store.deleteHabit(id) ? 200 : 404, { ok: true });
        return;
      }

      // Pomodoro
      if (method === 'POST' && pathname === '/api/pomodoro/start') {
        const body = await readBody<Parameters<FocusTickStore['startPomodoro']>[0]>(req);
        sendJson(res, 201, store.startPomodoro(body));
        return;
      }

      if (method === 'POST' && pathname.endsWith('/complete') && pathname.startsWith('/api/pomodoro/')) {
        const id = pathname.slice('/api/pomodoro/'.length, -'/complete'.length);
        const body = await readBody<{ completed?: boolean }>(req);
        const session = store.completePomodoro(id, body.completed ?? true);
        if (!session) {
          sendJson(res, 404, { error: 'Session not found' });
          return;
        }
        sendJson(res, 200, session);
        return;
      }

      // Block Rules
      if (method === 'POST' && pathname === '/api/rules') {
        const body = await readBody<Parameters<FocusTickStore['createBlockRule']>[0]>(req);
        sendJson(res, 201, store.createBlockRule(body));
        return;
      }

      if (method === 'PATCH' && pathname.startsWith('/api/rules/')) {
        const id = pathname.slice('/api/rules/'.length);
        const body = await readBody<Record<string, unknown>>(req);
        const result = store.updateBlockRule(id, body);
        if (!result.ok) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 200, result.rule);
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/rules/')) {
        const id = pathname.slice('/api/rules/'.length);
        const result = store.deleteBlockRule(id);
        if (!result.ok) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      // Strict Mode
      if (method === 'POST' && pathname === '/api/strict-mode/enable') {
        const body = await readBody<Parameters<FocusTickStore['enableStrictMode']>[0]>(req);
        sendJson(res, 200, store.enableStrictMode(body));
        return;
      }

      if (method === 'POST' && pathname === '/api/strict-mode/unlock') {
        const body = await readBody<{ challengeCode?: string }>(req);
        const result = store.unlockStrictMode(body.challengeCode);
        sendJson(res, result.ok ? 200 : 423, result);
        return;
      }

      if (method === 'POST' && pathname === '/api/strict-mode/alarm') {
        const body = await readBody<Parameters<FocusTickStore['updateStrictAlarm']>[0]>(req);
        sendJson(res, 200, store.updateStrictAlarm(body));
        return;
      }

      // Usage & Blocker Evaluation
      if (method === 'POST' && pathname === '/api/usage/record') {
        const body = await readBody<Parameters<FocusTickStore['recordUsage']>[0]>(req);
        sendJson(res, 200, store.recordUsage(body));
        return;
      }

      if (method === 'POST' && pathname === '/api/blocker/evaluate') {
        const body = await readBody<Parameters<FocusTickStore['evaluateTarget']>[0]>(req);
        sendJson(res, 200, store.evaluateTarget(body));
        return;
      }

      // Settings
      if (method === 'PATCH' && pathname === '/api/settings') {
        const body = await readBody<Record<string, unknown>>(req);
        sendJson(res, 200, store.updateSettings(body));
        return;
      }

      sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      sendJson(res, 500, { error: message });
    }
  });
}

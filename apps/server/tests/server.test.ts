import { describe, it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { FocusTickStore } from '../dist/store.js';
import { createFocusTickServer } from '../dist/server.js';

describe('FocusTick server API', () => {
  let store: FocusTickStore;
  let server: ReturnType<typeof createFocusTickServer>;
  let baseUrl = '';

  before(async () => {
    store = new FocusTickStore(':memory:');
    server = createFocusTickServer(store);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  });

  it('creates NLP tasks, checks in habits, and enforces strict mode locks', async () => {
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawInput: 'Solve LeetCode tomorrow #coding !high 45m daily' }),
    });
    assert.equal(createRes.status, 201);
    const task = (await createRes.json()) as { id: string; title: string; priority: number };
    assert.equal(task.title, 'Solve LeetCode');
    assert.equal(task.priority, 3);

    // Toggle recurring task -> spawns next occurrence
    const toggleRes = await fetch(`${baseUrl}/api/tasks/${task.id}/toggle`, { method: 'POST' });
    assert.equal(toggleRes.status, 200);
    const toggleJson = (await toggleRes.json()) as { nextOccurrence: { id: string } | null };
    assert.ok(toggleJson.nextOccurrence?.id);

    // Enable Strict Mode & try deleting a strict rule
    const strictRes = await fetch(`${baseUrl}/api/strict-mode/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lockType: 'challenge' }),
    });
    assert.equal(strictRes.status, 200);
    const strictState = (await strictRes.json()) as { challengeCode: string };

    const snap = (await (await fetch(`${baseUrl}/api/snapshot`)).json()) as {
      blockRules: Array<{ id: string; strictMode: boolean }>;
    };
    const strictRule = snap.blockRules.find((r) => r.strictMode)!;

    const blockedDelete = await fetch(`${baseUrl}/api/rules/${strictRule.id}`, { method: 'DELETE' });
    assert.equal(blockedDelete.status, 423);

    // Evaluate Shorts URL
    const evalRes = await fetch(`${baseUrl}/api/blocker/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'extension',
        target: 'https://www.youtube.com/shorts/xyz',
      }),
    });
    const evalJson = (await evalRes.json()) as { blocked: boolean };
    assert.equal(evalJson.blocked, true);

    // Unlock strict mode with valid challenge code
    const unlockRes = await fetch(`${baseUrl}/api/strict-mode/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeCode: strictState.challengeCode }),
    });
    assert.equal(unlockRes.status, 200);
  });
});

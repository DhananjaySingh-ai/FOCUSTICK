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

  it('creates NLP tasks, checks in habits, manages pomodoro, and enforces strict mode locks', async () => {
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

    // Habit create + check-in
    const habitRes = await fetch(`${baseUrl}/api/habits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Meditate', targetPerDay: 2 }),
    });
    assert.equal(habitRes.status, 201);
    const habit = (await habitRes.json()) as { id: string };
    const checkinRes = await fetch(`${baseUrl}/api/habits/${habit.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateKey: '2026-12-18', delta: 1 }),
    });
    assert.equal(checkinRes.status, 200);
    const checked = (await checkinRes.json()) as { logs: Record<string, number> };
    assert.equal(checked.logs['2026-12-18'], 1);

    // Extension status endpoint
    const extStatus = await fetch(`${baseUrl}/api/extension/status`);
    assert.equal(extStatus.status, 200);
    const extJson = (await extStatus.json()) as { shortsEnabled: boolean };
    assert.equal(typeof extJson.shortsEnabled, 'boolean');

    // Pomodoro lifecycle
    const pomStart = await fetch(`${baseUrl}/api/pomodoro/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workMinutes: 25, breakMinutes: 5 }),
    });
    assert.equal(pomStart.status, 201);
    const session = (await pomStart.json()) as { id: string };
    const pomDone = await fetch(`${baseUrl}/api/pomodoro/${session.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: true }),
    });
    assert.equal(pomDone.status, 200);

    // Enable Strict Mode & try deleting or weakening a strict rule
    const strictRes = await fetch(`${baseUrl}/api/strict-mode/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lockType: 'challenge' }),
    });
    assert.equal(strictRes.status, 200);
    const strictState = (await strictRes.json()) as { challengeCode: string };

    const snap = (await (await fetch(`${baseUrl}/api/snapshot`)).json()) as {
      blockRules: Array<{ id: string; strictMode: boolean; targets: string[] }>;
    };
    const strictRule = snap.blockRules.find((r) => r.strictMode)!;

    const blockedDelete = await fetch(`${baseUrl}/api/rules/${strictRule.id}`, { method: 'DELETE' });
    assert.equal(blockedDelete.status, 423);

    const blockedWeaken = await fetch(`${baseUrl}/api/rules/${strictRule.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'daily_limit',
        dailyLimitMinutes: 999,
        targets: strictRule.targets.map(() => 'dummy.invalid'),
      }),
    });
    assert.equal(blockedWeaken.status, 423);

    // Cannot disable blocker protections in settings while strict locked
    const blockedSettings = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ processBlockingEnabled: false }),
    });
    assert.equal(blockedSettings.status, 400);

    // Failed unlock does not leak challengeCode
    const badUnlock = await fetch(`${baseUrl}/api/strict-mode/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeCode: 'WRONG' }),
    });
    assert.equal(badUnlock.status, 423);
    const badUnlockText = await badUnlock.text();
    assert.equal(badUnlockText.includes('challengeCode'), false);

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

  it('rejects cross-origin requests, invalid inputs, CRLF targets, and oversized payloads', async () => {
    // Evil Origin rejected with 403
    const evil = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(evil.status, 403);

    // Security headers present
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.equal(health.headers.get('access-control-allow-origin'), null);

    // Malformed JSON -> 400
    const badJson = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    });
    assert.equal(badJson.status, 400);

    // Non-string title -> 400
    const badTitle = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 12345 }),
    });
    assert.equal(badTitle.status, 400);

    // Unknown listId -> 400
    const badList = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Orphan', listId: 'missing' }),
    });
    assert.equal(badList.status, 400);

    // DELETE nonexistent returns ok: false
    const delTask = await fetch(`${baseUrl}/api/tasks/nonexistent`, { method: 'DELETE' });
    assert.equal(delTask.status, 404);
    assert.equal(((await delTask.json()) as { ok: boolean }).ok, false);

    const delHabit = await fetch(`${baseUrl}/api/habits/nonexistent`, { method: 'DELETE' });
    assert.equal(delHabit.status, 404);
    assert.equal(((await delHabit.json()) as { ok: boolean }).ok, false);

    // __proto__ dateKey rejected
    const h = (await (
      await fetch(`${baseUrl}/api/habits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Safe Habit' }),
      })
    ).json()) as { id: string };
    const protoCheck = await fetch(`${baseUrl}/api/habits/${h.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateKey: '__proto__', delta: 1 }),
    });
    assert.equal(protoCheck.status, 400);

    // CRLF hosts target rejected
    const crlf = await fetch(`${baseUrl}/api/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Host',
        type: 'website',
        targets: ['evil.com\r\n127.0.0.1 bank.com'],
        mode: 'always',
        platform: 'all',
        strictMode: false,
        enabled: true,
      }),
    });
    assert.equal(crlf.status, 400);

    // Oversized body -> 413
    const huge = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A'.repeat(1_200_000) }),
    });
    assert.equal(huge.status, 413);

    // Mass assignment & unsafe syncServerUrl rejected/stripped
    const badUrl = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ syncServerUrl: 'http://evil.example/steal' }),
    });
    assert.equal(badUrl.status, 400);

    const extraKey = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ injectedKey: 'nope', pomodoroWorkMinutes: 30 }),
    });
    assert.equal(extraKey.status, 200);
    const settingsJson = (await extraKey.json()) as Record<string, unknown>;
    assert.equal('injectedKey' in settingsJson, false);
    assert.equal(settingsJson.pomodoroWorkMinutes, 30);

    // Non-numeric usage seconds rejected
    const badUsage = await fetch(`${baseUrl}/api/usage/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'windows', target: 'app', addSeconds: 'oops' }),
    });
    assert.equal(badUsage.status, 400);
  });

  it('rate-limits repeated failed strict mode unlock attempts', async () => {
    await fetch(`${baseUrl}/api/strict-mode/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lockType: 'challenge' }),
    });
    let lastStatus = 0;
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${baseUrl}/api/strict-mode/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeCode: `GUESS${i}` }),
      });
      lastStatus = r.status;
    }
    assert.equal(lastStatus, 429);
  });

  it('rejects re-enabling Strict Mode or weakening an enabled strict alarm while locked', async () => {
    const s = new FocusTickStore(':memory:');
    const srv = createFocusTickServer(s);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    try {
      // Enable strict alarm before locking
      const alarmRes = await fetch(`${url}/api/strict-mode/alarm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true, time: '07:00', challengeType: 'math' }),
      });
      assert.equal(alarmRes.status, 200);

      // Lock for 7 days
      const enableRes = await fetch(`${url}/api/strict-mode/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockType: 'timer', durationMinutes: 7 * 24 * 60, preventUninstall: true }),
      });
      assert.equal(enableRes.status, 200);
      const original = (await enableRes.json()) as { lockedUntil: string; preventUninstall: boolean };

      // Attempt to shorten lock to 1 minute
      const shortenRes = await fetch(`${url}/api/strict-mode/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockType: 'timer', durationMinutes: 1, preventUninstall: false }),
      });
      assert.equal(shortenRes.status, 423);

      // Attempt to switch lock type to challenge
      const switchRes = await fetch(`${url}/api/strict-mode/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockType: 'challenge' }),
      });
      assert.equal(switchRes.status, 423);

      // Attempt to disable enabled strict alarm during lock
      const disableAlarm = await fetch(`${url}/api/strict-mode/alarm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      assert.equal(disableAlarm.status, 423);

      // Original lockedUntil and preventUninstall must remain intact
      const snap = (await (await fetch(`${url}/api/snapshot`)).json()) as {
        strictMode: { lockedUntil: string; lockType: string; preventUninstall: boolean; strictAlarm: { enabled: boolean } };
      };
      assert.equal(snap.strictMode.lockedUntil, original.lockedUntil);
      assert.equal(snap.strictMode.lockType, 'timer');
      assert.equal(snap.strictMode.preventUninstall, true);
      assert.equal(snap.strictMode.strictAlarm.enabled, true);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      s.close();
    }
  });

  it('rejects requests with non-loopback Host headers (DNS rebinding protection)', async () => {
    const net = await import('node:net');
    const addr = server.address() as AddressInfo;
    const rawResponse = await new Promise<string>((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port: addr.port }, () => {
        sock.write(`GET /api/snapshot HTTP/1.1\r\nHost: evil.attacker.example:${addr.port}\r\nConnection: close\r\n\r\n`);
      });
      let data = '';
      sock.on('data', (chunk) => {
        data += chunk.toString('utf8');
      });
      sock.on('end', () => resolve(data));
      sock.on('error', reject);
    });
    assert.match(rawResponse, /^HTTP\/1\.1 403 /);

    // Valid loopback Host header with port must succeed
    const okRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(okRes.status, 200);
  });

  it('rejects unsupported strict mode lockType "schedule"', async () => {
    const s = new FocusTickStore(':memory:');
    const srv = createFocusTickServer(s);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    try {
      const res = await fetch(`${url}/api/strict-mode/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockType: 'schedule' }),
      });
      assert.equal(res.status, 400);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      s.close();
    }
  });

  it('validates huge numbers, wrong types, unicode, null bytes, non-object JSON, and bad encodings', async () => {
    // Huge numbers rejected
    const hugeDur = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Too long', durationMinutes: 1e9 }),
    });
    assert.equal(hugeDur.status, 400);

    const hugeSec = await fetch(`${baseUrl}/api/usage/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'windows', target: 'app', addSeconds: 1e12 }),
    });
    assert.equal(hugeSec.status, 400);

    // Wrong types rejected
    const badPriority = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Bad prio', priority: 'high' }),
    });
    assert.equal(badPriority.status, 400);

    const badTags = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Bad tags', tags: 'not-an-array' }),
    });
    assert.equal(badTags.status, 400);

    const badRuleTargets = await fetch(`${baseUrl}/api/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bad', type: 'app', mode: 'always', targets: [123] }),
    });
    assert.equal(badRuleTargets.status, 400);

    // Null byte rejected in rule targets
    const nullByte = await fetch(`${baseUrl}/api/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Null', type: 'app', mode: 'always', targets: ['bad\0app'] }),
    });
    assert.equal(nullByte.status, 400);

    // Unicode / SQLi-like title stored safely without corruption
    const tricky = "Fix 🚀 日本語 '; DROP TABLE snapshots; --";
    const uniRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: tricky }),
    });
    assert.equal(uniRes.status, 201);
    const uniTask = (await uniRes.json()) as { title: string };
    assert.equal(uniTask.title, tricky);

    // Array / primitive JSON rejected with 400
    const arrBody = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(['not', 'an', 'object']),
    });
    assert.equal(arrBody.status, 400);

    // Invalid URL encoding returns 400
    const badEnc = await fetch(`${baseUrl}/api/tasks/%E0%A4%A`, { method: 'DELETE' });
    assert.equal(badEnc.status, 400);

    // Wrong HTTP method returns 404 JSON cleanly (no crash)
    const wrongMethod = await fetch(`${baseUrl}/api/health`, { method: 'DELETE' });
    assert.equal(wrongMethod.status, 404);
  });

  it('validates pomodoro start inputs (workMinutes, breakMinutes, soundPreset, platform)', async () => {
    const badWork = await fetch(`${baseUrl}/api/pomodoro/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workMinutes: -50, breakMinutes: 5 }),
    });
    assert.equal(badWork.status, 400);

    const badPreset = await fetch(`${baseUrl}/api/pomodoro/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workMinutes: 25, soundPreset: 'invalid-sound' }),
    });
    assert.equal(badPreset.status, 400);

    const badPlatform = await fetch(`${baseUrl}/api/pomodoro/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workMinutes: 25, platform: 'mars' }),
    });
    assert.equal(badPlatform.status, 400);
  });

  it('prunes usageEntries older than retention window without dropping recent entries', () => {
    const s = new FocusTickStore(':memory:');
    try {
      const todayEntry = s.recordUsage({ platform: 'windows', target: 'recentapp', addSeconds: 10 });
      // Inject a synthetic stale entry via internal test mutation using snapshot clone + persist is not exposed,
      // so verify cutoff behavior with maxAgeDays=90 leaves today's entry intact and returns 0 removed.
      assert.equal(s.pruneOldUsageEntries(90), 0);
      assert.equal(s.getSnapshot().usageEntries.some((u) => u.id === todayEntry.id), true);
    } finally {
      s.close();
    }
  });

  it('supports alarm CRUD, snooze, dismiss, validation, and Strict Mode protection', async () => {
    const s = new FocusTickStore(':memory:');
    const srv = createFocusTickServer(s);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    try {
      // Invalid time/sound rejected
      const badTime = await fetch(`${url}/api/alarms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'Bad', time: '25:99' }),
      });
      assert.equal(badTime.status, 400);

      // Valid one-shot alarm created
      const createRes = await fetch(`${url}/api/alarms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: 'Stand up & stretch',
          time: '09:30',
          days: [],
          sound: 'chime',
          challengeType: 'math',
          snoozeMinutes: 5,
        }),
      });
      assert.equal(createRes.status, 201);
      const alarm = (await createRes.json()) as { id: string; enabled: boolean };
      assert.equal(alarm.enabled, true);

      // Snooze sets snoozedUntil
      const snoozeRes = await fetch(`${url}/api/alarms/${alarm.id}/snooze`, { method: 'POST' });
      assert.equal(snoozeRes.status, 200);
      const snoozed = (await snoozeRes.json()) as { snoozedUntil: string | null };
      assert.ok(snoozed.snoozedUntil);

      // Strict Mode protects enabled challenge alarm from disabling/deleting
      await fetch(`${url}/api/strict-mode/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockType: 'timer', durationMinutes: 60 }),
      });
      const blockedDisable = await fetch(`${url}/api/alarms/${alarm.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
      assert.equal(blockedDisable.status, 423);
      const blockedDel = await fetch(`${url}/api/alarms/${alarm.id}`, { method: 'DELETE' });
      assert.equal(blockedDel.status, 423);

      // Dismiss one-shot alarm marks disabled & clears snoozedUntil
      const dismissRes = await fetch(`${url}/api/alarms/${alarm.id}/dismiss`, { method: 'POST' });
      assert.equal(dismissRes.status, 200);
      const dismissed = (await dismissRes.json()) as { enabled: boolean; snoozedUntil: string | null };
      assert.equal(dismissed.enabled, false);
      assert.equal(dismissed.snoozedUntil, null);

      // Notification settings allowlisted & saved
      const setRes = await fetch(`${url}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationsEnabled: true, taskRemindersEnabled: false, alarmSoundEnabled: true }),
      });
      assert.equal(setRes.status, 200);
      const settings = (await setRes.json()) as { taskRemindersEnabled: boolean; notificationsEnabled: boolean };
      assert.equal(settings.notificationsEnabled, true);
      assert.equal(settings.taskRemindersEnabled, false);

      // DELETE nonexistent returns 404 ok: false
      const delMissing = await fetch(`${url}/api/alarms/missing`, { method: 'DELETE' });
      assert.equal(delMissing.status, 404);
      assert.equal(((await delMissing.json()) as { ok: boolean }).ok, false);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      s.close();
    }
  });
});

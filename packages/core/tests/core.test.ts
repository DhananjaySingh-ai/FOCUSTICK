import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNaturalTaskInput,
  calculateHabitStats,
  computeNextDueDate,
  evaluateBlockRules,
  generateChallengeCode,
  isStrictModeLocked,
  isValidHostname,
  isWithinSchedule,
  formatDateKey,
  type BlockRule,
  type HabitItem,
  type StrictModeState,
} from '../dist/index.js';

describe('parseNaturalTaskInput', () => {
  it('parses tags, priority, duration, recurrence, and time', () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    const parsed = parseNaturalTaskInput(
      'Review system design tomorrow at 4:30pm #work !high 45m every weekday *constant',
      now
    );

    assert.equal(parsed.title, 'Review system design');
    assert.deepEqual(parsed.tags, ['work']);
    assert.equal(parsed.priority, 3);
    assert.equal(parsed.durationMinutes, 45);
    assert.equal(parsed.recurrence, 'weekdays');
    assert.equal(parsed.constantReminder, true);
    assert.ok(parsed.dueAt);
    const due = new Date(parsed.dueAt!);
    assert.equal(due.getHours(), 16);
    assert.equal(due.getMinutes(), 30);
  });
});

describe('habit and recurrence calculations', () => {
  it('computes current and longest streaks', () => {
    const today = new Date('2026-12-17T12:00:00');
    const d1 = formatDateKey(new Date('2026-12-15T12:00:00'));
    const d2 = formatDateKey(new Date('2026-12-16T12:00:00'));
    const d3 = formatDateKey(today);

    const habit: HabitItem = {
      id: 'h1',
      name: 'Read 20 pages',
      color: '#4f46e5',
      frequency: 'daily',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      targetPerDay: 1,
      reminderTime: '21:00',
      logs: { [d1]: 1, [d2]: 1, [d3]: 1 },
      createdAt: today.toISOString(),
      archived: false,
    };

    const stats = calculateHabitStats(habit, today);
    assert.equal(stats.currentStreak, 3);
    assert.equal(stats.longestStreak, 3);
    assert.equal(stats.totalCompletions, 3);
  });

  it('skips weekends for weekdays recurrence', () => {
    // Friday Dec 18, 2026 -> next weekday is Monday Dec 21, 2026
    const next = computeNextDueDate('2026-12-18T09:00:00.000Z', 'weekdays');
    assert.ok(next);
    assert.equal(new Date(next!).getDay(), 1);
  });
});

describe('block rule evaluator & strict mode', () => {
  it('matches Shorts/Reels, daily limits, and goal-based rules', () => {
    const now = new Date('2026-12-17T14:00:00');
    const today = formatDateKey(now);

    const rules: BlockRule[] = [
      {
        id: 'r1',
        name: 'No Shorts/Reels',
        type: 'shorts_reels',
        targets: [],
        mode: 'always',
        platform: 'all',
        strictMode: true,
        enabled: true,
        createdAt: now.toISOString(),
      },
      {
        id: 'r2',
        name: 'Reddit 15m Limit',
        type: 'website',
        targets: ['reddit.com'],
        mode: 'daily_limit',
        dailyLimitMinutes: 15,
        platform: 'all',
        strictMode: false,
        enabled: true,
        createdAt: now.toISOString(),
      },
    ];

    const shortsRes = evaluateBlockRules(rules, {
      now,
      platform: 'extension',
      target: 'https://www.youtube.com/shorts/abc123',
      pomodoroActive: false,
      usageEntries: [],
      tasks: [],
    });
    assert.equal(shortsRes.blocked, true);

    const redditRes = evaluateBlockRules(rules, {
      now,
      platform: 'extension',
      target: 'https://www.reddit.com/r/programming',
      pomodoroActive: false,
      usageEntries: [
        {
          id: 'u1',
          date: today,
          platform: 'extension',
          target: 'reddit.com',
          displayName: 'reddit.com',
          category: 'distracting',
          activeSeconds: 960,
          launches: 2,
          blockedAttempts: 0,
          updatedAt: now.toISOString(),
        },
      ],
      tasks: [],
    });
    assert.equal(redditRes.blocked, true);
  });

  it('locks strict mode until timer expires', () => {
    const state: StrictModeState = {
      active: true,
      lockType: 'timer',
      lockedUntil: '2026-12-17T18:00:00.000Z',
      challengeCode: 'ABCD1234',
      preventUninstall: true,
      strictAlarm: { enabled: false, time: '07:00', challengeType: 'math', lastDismissedDate: null },
    };
    assert.equal(isStrictModeLocked(state, new Date('2026-12-17T17:00:00.000Z')), true);
    assert.equal(isStrictModeLocked(state, new Date('2026-12-17T19:00:00.000Z')), false);
    assert.equal(
      isStrictModeLocked({ ...state, lockedUntil: 'invalid-date' }, new Date('2026-12-17T19:00:00.000Z')),
      true
    );
  });

  it('prevents false-positive substring domain blocking and validates hostnames', () => {
    const now = new Date('2026-12-17T14:00:00');
    const rules: BlockRule[] = [
      {
        id: 'x',
        name: 'Block X',
        type: 'website',
        targets: ['x.com'],
        mode: 'always',
        platform: 'all',
        strictMode: false,
        enabled: true,
        createdAt: now.toISOString(),
      },
    ];
    assert.equal(
      evaluateBlockRules(rules, {
        now,
        platform: 'extension',
        target: 'https://www.netflix.com/watch/1',
        pomodoroActive: false,
        usageEntries: [],
        tasks: [],
      }).blocked,
      false
    );
    assert.equal(
      evaluateBlockRules(rules, {
        now,
        platform: 'extension',
        target: 'https://mobile.x.com/home',
        pomodoroActive: false,
        usageEntries: [],
        tasks: [],
      }).blocked,
      true
    );
    assert.equal(isValidHostname('reddit.com'), true);
    assert.equal(isValidHostname('evil.com\r\n127.0.0.1 bank.com'), false);
    assert.equal(isValidHostname('127.0.0.1'), false);
    assert.equal(isWithinSchedule({ days: [now.getDay()], startTime: '25:00', endTime: '99:00' }, now), false);
    assert.equal(generateChallengeCode(16).length, 16);
  });

  it('handles NLP invalid dates, absurd durations, monthly rollover, and targetPerDay=0', () => {
    const invalid = parseNaturalTaskInput('Appt 2026-02-31 999999h at 13pm');
    assert.equal(invalid.dueAt, null);
    assert.equal(invalid.durationMinutes, 1440);

    const feb = computeNextDueDate('2026-01-31T10:00:00.000Z', 'monthly');
    assert.ok(feb?.startsWith('2026-02-28'));

    const stats = calculateHabitStats(
      {
        id: 'h0',
        name: 'Zero Target',
        color: '#000',
        frequency: 'daily',
        targetDays: [0, 1, 2, 3, 4, 5, 6],
        targetPerDay: 0,
        reminderTime: null,
        logs: {},
        createdAt: new Date().toISOString(),
        archived: false,
      },
      new Date('2026-12-17T12:00:00')
    );
    assert.equal(stats.currentStreak, 0);
  });
});

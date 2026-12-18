import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNaturalTaskInput,
  calculateHabitStats,
  computeNextDueDate,
  evaluateBlockRules,
  formatNextAlarmTime,
  generateChallengeCode,
  isAlarmDue,
  isStrictModeLocked,
  isValidHostname,
  isWithinSchedule,
  formatDateKey,
  type AlarmItem,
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

  it('evaluates overnight schedules, launch limits, goal-based unlocks, and platform scoping', () => {
    // Overnight schedule 22:00-06:00 on Friday (day 5)
    const friNight = new Date('2026-12-18T23:30:00');
    const friMorning = new Date('2026-12-18T02:15:00');
    const friNoon = new Date('2026-12-18T12:00:00');
    const satNight = new Date('2026-12-19T23:30:00');
    const overnight = { days: [5], startTime: '22:00', endTime: '06:00' };
    assert.equal(isWithinSchedule(overnight, friNight), true);
    assert.equal(isWithinSchedule(overnight, friMorning), true);
    assert.equal(isWithinSchedule(overnight, friNoon), false);
    assert.equal(isWithinSchedule(overnight, satNight), false);

    // Launch limit + platform scoping
    const today = formatDateKey(friNoon);
    const rules: BlockRule[] = [
      {
        id: 'launch1',
        name: 'Instagram 3 opens',
        type: 'app',
        targets: ['instagram'],
        mode: 'launch_limit',
        launchLimitCount: 3,
        platform: 'windows',
        strictMode: false,
        enabled: true,
        createdAt: friNoon.toISOString(),
      },
      {
        id: 'goal1',
        name: 'Gaming goal unlock',
        type: 'app',
        targets: ['steam'],
        mode: 'goal_based',
        goalConfig: {
          requiredProductiveMinutes: 30,
          requiredTasksCompleted: 1,
          rewardMinutes: 20,
          productiveTargets: ['code'],
        },
        platform: 'all',
        strictMode: false,
        enabled: true,
        createdAt: friNoon.toISOString(),
      },
      {
        id: 'pomo1',
        name: 'Pomo lock',
        type: 'website',
        targets: ['news.ycombinator.com'],
        mode: 'pomodoro_only',
        platform: 'all',
        strictMode: false,
        enabled: true,
        createdAt: friNoon.toISOString(),
      },
    ];

    // Wrong platform -> not blocked
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'extension',
        target: 'instagram',
        pomodoroActive: false,
        usageEntries: [
          {
            id: 'u1',
            date: today,
            platform: 'windows',
            target: 'instagram',
            displayName: 'instagram',
            category: 'distracting',
            activeSeconds: 60,
            launches: 5,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
        ],
        tasks: [],
      }).blocked,
      false
    );

    // Matching platform at launch limit -> blocked
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'windows',
        target: 'instagram',
        pomodoroActive: false,
        usageEntries: [
          {
            id: 'u2',
            date: today,
            platform: 'windows',
            target: 'instagram',
            displayName: 'instagram',
            category: 'distracting',
            activeSeconds: 60,
            launches: 3,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
        ],
        tasks: [],
      }).blocked,
      true
    );

    // Goal-based: blocked when tasks unmet, unlocked when both met, blocked again after reward exhausted
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'windows',
        target: 'steam',
        pomodoroActive: false,
        usageEntries: [
          {
            id: 'p1',
            date: today,
            platform: 'windows',
            target: 'code',
            displayName: 'VS Code',
            category: 'productive',
            activeSeconds: 1800,
            launches: 1,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
        ],
        tasks: [],
      }).blocked,
      true
    );

    const doneTask = {
      id: 't1',
      listId: 'inbox',
      title: 'Done',
      notes: '',
      priority: 1 as const,
      tags: [],
      subtasks: [],
      dueAt: null,
      durationMinutes: 30,
      reminderAt: null,
      constantReminder: false,
      recurrence: 'none' as const,
      completedAt: friNoon.toISOString(),
      createdAt: friNoon.toISOString(),
      updatedAt: friNoon.toISOString(),
    };

    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'windows',
        target: 'steam',
        pomodoroActive: false,
        usageEntries: [
          {
            id: 'p1',
            date: today,
            platform: 'windows',
            target: 'code',
            displayName: 'VS Code',
            category: 'productive',
            activeSeconds: 1800,
            launches: 1,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
        ],
        tasks: [doneTask],
      }).blocked,
      false
    );

    // Exhaust 20m reward -> blocked again
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'windows',
        target: 'steam',
        pomodoroActive: false,
        usageEntries: [
          {
            id: 'p1',
            date: today,
            platform: 'windows',
            target: 'code',
            displayName: 'VS Code',
            category: 'productive',
            activeSeconds: 1800,
            launches: 1,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
          {
            id: 's1',
            date: today,
            platform: 'windows',
            target: 'steam',
            displayName: 'Steam',
            category: 'distracting',
            activeSeconds: 1200,
            launches: 1,
            blockedAttempts: 0,
            updatedAt: friNoon.toISOString(),
          },
        ],
        tasks: [doneTask],
      }).blocked,
      true
    );

    // Pomodoro-only toggles correctly
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'extension',
        target: 'https://news.ycombinator.com/',
        pomodoroActive: false,
        usageEntries: [],
        tasks: [],
      }).blocked,
      false
    );
    assert.equal(
      evaluateBlockRules(rules, {
        now: friNoon,
        platform: 'extension',
        target: 'https://news.ycombinator.com/',
        pomodoroActive: true,
        usageEntries: [],
        tasks: [],
      }).blocked,
      true
    );
  });

  it('computes habit streaks across year boundaries and custom weekdays, and parses NLP edge cases', () => {
    const newYears = new Date('2027-01-02T12:00:00');
    const habit: HabitItem = {
      id: 'ny',
      name: 'Journal',
      color: '#10b981',
      frequency: 'daily',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      targetPerDay: 1,
      reminderTime: null,
      logs: {
        '2026-12-30': 1,
        '2026-12-31': 1,
        '2027-01-01': 1,
        '2027-01-02': 1,
      },
      createdAt: '2026-12-01T00:00:00.000Z',
      archived: false,
    };
    const stats = calculateHabitStats(habit, newYears);
    assert.equal(stats.currentStreak, 4);
    assert.equal(stats.longestStreak, 4);

    // Custom DST-period spring forward week (March 7-9, 2026)
    const afterDst = new Date('2026-03-09T12:00:00');
    const dstHabit: HabitItem = {
      ...habit,
      logs: { '2026-03-07': 1, '2026-03-08': 1, '2026-03-09': 1 },
    };
    assert.equal(calculateHabitStats(dstHabit, afterDst).currentStreak, 3);

    // NLP edge cases: 12am, 12pm, 1.5h, unicode, duplicate tags, 0m clamp
    const base = new Date('2026-12-18T10:00:00');
    const midnight = parseNaturalTaskInput('Backup 2026-12-20 at 12am #ops #ops 1.5h !!', base);
    assert.equal(new Date(midnight.dueAt!).getHours(), 0);
    assert.equal(midnight.durationMinutes, 90);
    assert.deepEqual(midnight.tags, ['ops']);
    assert.equal(midnight.priority, 2);

    const noon = parseNaturalTaskInput('Lunch today at 12pm 0m 日本語タスク', base);
    assert.equal(new Date(noon.dueAt!).getHours(), 12);
    assert.equal(noon.durationMinutes, 5);
    assert.equal(noon.title, 'Lunch 日本語タスク');
  });

  it('evaluates alarm schedules, snooze expiration, same-day deduplication, and next-trigger labels', () => {
    const fridayMorning = new Date('2026-12-18T07:00:15');
    const alarm: AlarmItem = {
      id: 'a1',
      label: 'Morning Focus',
      time: '07:00',
      days: [1, 2, 3, 4, 5], // weekdays
      enabled: true,
      sound: 'strict',
      challengeType: 'math',
      snoozeMinutes: 5,
      snoozedUntil: null,
      lastTriggeredDate: null,
      createdAt: fridayMorning.toISOString(),
    };

    assert.equal(isAlarmDue(alarm, fridayMorning), true);
    assert.equal(isAlarmDue({ ...alarm, enabled: false }, fridayMorning), false);
    assert.equal(isAlarmDue({ ...alarm, days: [0, 6] }, fridayMorning), false);
    assert.equal(isAlarmDue({ ...alarm, lastTriggeredDate: '2026-12-18' }, fridayMorning), false);

    // Snoozed into future -> not due yet; snoozed in past -> due even if same-day already triggered
    const snoozedFuture = new Date('2026-12-18T07:05:00').toISOString();
    assert.equal(
      isAlarmDue({ ...alarm, lastTriggeredDate: '2026-12-18', snoozedUntil: snoozedFuture }, fridayMorning),
      false
    );
    const snoozedNow = new Date('2026-12-18T07:00:00').toISOString();
    assert.equal(
      isAlarmDue({ ...alarm, lastTriggeredDate: '2026-12-18', snoozedUntil: snoozedNow }, fridayMorning),
      true
    );

    assert.equal(formatNextAlarmTime({ ...alarm, enabled: false }, fridayMorning), 'Off');
    assert.equal(formatNextAlarmTime({ ...alarm, snoozedUntil: snoozedFuture }, fridayMorning), 'Snoozed • 5m left');
    assert.equal(
      formatNextAlarmTime({ ...alarm, lastTriggeredDate: '2026-12-18' }, fridayMorning),
      'Mon at 07:00'
    );
  });
});

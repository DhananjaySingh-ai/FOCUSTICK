import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeNextDueDate,
  evaluateBlockRules,
  formatDateKey,
  generateChallengeCode,
  isStrictModeLocked,
  normalizeTarget,
  parseNaturalTaskInput,
  type AppSettings,
  type BlockRule,
  type FocusTickSnapshot,
  type HabitItem,
  type PomodoroSession,
  type StrictModeState,
  type TaskItem,
  type TaskList,
  type UsageEntry,
} from '@focustick/core';

function createDefaultSnapshot(): FocusTickSnapshot {
  const now = new Date().toISOString();
  return {
    lists: [
      { id: 'inbox', name: 'Inbox', color: '#4f46e5', isDefault: true, createdAt: now },
      { id: 'work', name: 'Deep Work', color: '#0ea5e9', folderName: 'Focus', createdAt: now },
      { id: 'personal', name: 'Personal', color: '#10b981', createdAt: now },
    ],
    tasks: [
      {
        id: randomUUID(),
        listId: 'work',
        title: 'Set up FocusTick daily blocking & time blocks',
        notes: 'Use NLP quick add like: "Review notes tomorrow at 5pm #study !high 45m"',
        priority: 2,
        tags: ['setup', 'focus'],
        subtasks: [
          { id: randomUUID(), title: 'Add distracting sites/apps to Block Rules', done: false },
          { id: randomUUID(), title: 'Schedule first Pomodoro focus block', done: false },
        ],
        dueAt: now,
        durationMinutes: 30,
        reminderAt: null,
        constantReminder: false,
        locationReminder: null,
        recurrence: 'none',
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    habits: [
      {
        id: randomUUID(),
        name: 'Deep Work (60 min distraction-free)',
        color: '#6366f1',
        frequency: 'daily',
        targetDays: [0, 1, 2, 3, 4, 5, 6],
        targetPerDay: 1,
        reminderTime: '09:00',
        logs: {},
        createdAt: now,
        archived: false,
      },
      {
        id: randomUUID(),
        name: 'Zero Doomscrolling Before Noon',
        color: '#10b981',
        frequency: 'daily',
        targetDays: [0, 1, 2, 3, 4, 5, 6],
        targetPerDay: 1,
        reminderTime: '12:00',
        logs: {},
        createdAt: now,
        archived: false,
      },
    ],
    pomodoroSessions: [],
    blockRules: [
      {
        id: randomUUID(),
        name: 'Block YouTube Shorts & Instagram Reels',
        type: 'shorts_reels',
        targets: ['youtube.com/shorts', 'instagram.com/reels', 'facebook.com/reel', 'tiktok.com'],
        mode: 'always',
        platform: 'all',
        strictMode: true,
        enabled: true,
        createdAt: now,
      },
      {
        id: randomUUID(),
        name: 'Adult Content Shield',
        type: 'adult_content',
        targets: [],
        mode: 'always',
        platform: 'all',
        strictMode: true,
        enabled: true,
        createdAt: now,
      },
      {
        id: randomUUID(),
        name: 'Social Media Focus Lock',
        type: 'website',
        targets: ['reddit.com', 'x.com', 'twitter.com', 'instagram.com'],
        mode: 'pomodoro_only',
        platform: 'all',
        strictMode: false,
        enabled: true,
        createdAt: now,
      },
    ],
    strictMode: {
      active: false,
      lockType: 'timer',
      lockedUntil: null,
      challengeCode: generateChallengeCode(),
      preventUninstall: true,
      strictAlarm: {
        enabled: false,
        time: '07:00',
        challengeType: 'math',
        lastDismissedDate: null,
      },
    },
    usageEntries: [],
    settings: {
      pomodoroWorkMinutes: 25,
      pomodoroBreakMinutes: 5,
      blockDuringPomodoro: true,
      hostsBlockingEnabled: false,
      processBlockingEnabled: true,
      defaultNoisePreset: 'rain',
      syncServerUrl: 'http://127.0.0.1:47821',
    },
    updatedAt: now,
  };
}

export class FocusTickStore {
  private db: DatabaseSync;
  private state: FocusTickSnapshot;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS snapshots (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const row = this.db.prepare('SELECT payload FROM snapshots WHERE id = ?').get('main') as
      | { payload: string }
      | undefined;
    if (row) {
      this.state = JSON.parse(row.payload) as FocusTickSnapshot;
    } else {
      this.state = createDefaultSnapshot();
      this.persist();
    }
  }

  private persist(): void {
    this.state.updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO snapshots (id, payload, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`
      )
      .run('main', JSON.stringify(this.state), this.state.updatedAt);
  }

  close(): void {
    this.db.close();
  }

  getSnapshot(): FocusTickSnapshot {
    return structuredClone(this.state);
  }

  // --- Lists ---
  createList(input: { name: string; color?: string; folderName?: string }): TaskList {
    const list: TaskList = {
      id: randomUUID(),
      name: input.name.trim(),
      color: input.color ?? '#6366f1',
      folderName: input.folderName?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    this.state.lists.push(list);
    this.persist();
    return list;
  }

  deleteList(id: string): boolean {
    const target = this.state.lists.find((l) => l.id === id);
    if (!target || target.isDefault) return false;
    this.state.lists = this.state.lists.filter((l) => l.id !== id);
    for (const task of this.state.tasks) {
      if (task.listId === id) task.listId = 'inbox';
    }
    this.persist();
    return true;
  }

  // --- Tasks ---
  createTask(input: {
    rawInput?: string;
    title?: string;
    listId?: string;
    notes?: string;
    priority?: TaskItem['priority'];
    tags?: string[];
    dueAt?: string | null;
    durationMinutes?: number;
    reminderAt?: string | null;
    constantReminder?: boolean;
    locationReminder?: string | null;
    recurrence?: TaskItem['recurrence'];
    subtasks?: Array<{ title: string; done?: boolean }>;
  }): TaskItem {
    const now = new Date();
    const parsed = input.rawInput ? parseNaturalTaskInput(input.rawInput, now) : null;
    const nowIso = now.toISOString();

    const task: TaskItem = {
      id: randomUUID(),
      listId: input.listId ?? 'inbox',
      title: (input.title ?? parsed?.title ?? 'Untitled Task').trim(),
      notes: input.notes ?? '',
      priority: input.priority ?? parsed?.priority ?? 0,
      tags: input.tags ?? parsed?.tags ?? [],
      subtasks: (input.subtasks ?? []).map((s) => ({
        id: randomUUID(),
        title: s.title,
        done: Boolean(s.done),
      })),
      dueAt: input.dueAt !== undefined ? input.dueAt : (parsed?.dueAt ?? null),
      durationMinutes: input.durationMinutes ?? parsed?.durationMinutes ?? 30,
      reminderAt: input.reminderAt !== undefined ? input.reminderAt : (parsed?.dueAt ?? null),
      constantReminder: input.constantReminder ?? parsed?.constantReminder ?? false,
      locationReminder: input.locationReminder ?? null,
      recurrence: input.recurrence ?? parsed?.recurrence ?? 'none',
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.tasks.unshift(task);
    this.persist();
    return task;
  }

  updateTask(id: string, patch: Partial<TaskItem>): TaskItem | null {
    const idx = this.state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const updated: TaskItem = {
      ...this.state.tasks[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.state.tasks[idx] = updated;
    this.persist();
    return updated;
  }

  toggleTask(id: string): { task: TaskItem; nextOccurrence: TaskItem | null } | null {
    const idx = this.state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const current = this.state.tasks[idx];
    const nowIso = new Date().toISOString();
    const completing = current.completedAt === null;

    current.completedAt = completing ? nowIso : null;
    current.updatedAt = nowIso;

    let nextOccurrence: TaskItem | null = null;
    if (completing && current.recurrence !== 'none') {
      const nextDue = computeNextDueDate(current.dueAt, current.recurrence);
      nextOccurrence = {
        ...structuredClone(current),
        id: randomUUID(),
        dueAt: nextDue,
        reminderAt: nextDue,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        subtasks: current.subtasks.map((s) => ({ ...s, id: randomUUID(), done: false })),
      };
      this.state.tasks.unshift(nextOccurrence);
    }

    this.persist();
    return { task: current, nextOccurrence };
  }

  deleteTask(id: string): boolean {
    const before = this.state.tasks.length;
    this.state.tasks = this.state.tasks.filter((t) => t.id !== id);
    if (this.state.tasks.length === before) return false;
    this.persist();
    return true;
  }

  // --- Habits ---
  createHabit(input: {
    name: string;
    color?: string;
    frequency?: HabitItem['frequency'];
    targetDays?: number[];
    targetPerDay?: number;
    reminderTime?: string | null;
  }): HabitItem {
    const habit: HabitItem = {
      id: randomUUID(),
      name: input.name.trim(),
      color: input.color ?? '#10b981',
      frequency: input.frequency ?? 'daily',
      targetDays: input.targetDays ?? [0, 1, 2, 3, 4, 5, 6],
      targetPerDay: Math.max(1, input.targetPerDay ?? 1),
      reminderTime: input.reminderTime ?? null,
      logs: {},
      createdAt: new Date().toISOString(),
      archived: false,
    };
    this.state.habits.push(habit);
    this.persist();
    return habit;
  }

  checkInHabit(id: string, dateKey: string, delta = 1): HabitItem | null {
    const habit = this.state.habits.find((h) => h.id === id);
    if (!habit) return null;
    const prev = habit.logs[dateKey] ?? 0;
    const next = Math.max(0, prev + delta);
    if (next === 0) {
      delete habit.logs[dateKey];
    } else {
      habit.logs[dateKey] = next;
    }
    this.persist();
    return habit;
  }

  deleteHabit(id: string): boolean {
    const before = this.state.habits.length;
    this.state.habits = this.state.habits.filter((h) => h.id !== id);
    if (this.state.habits.length === before) return false;
    this.persist();
    return true;
  }

  // --- Pomodoro ---
  startPomodoro(input: {
    taskId?: string | null;
    taskTitle?: string | null;
    workMinutes?: number;
    breakMinutes?: number;
    soundPreset?: PomodoroSession['soundPreset'];
    platform?: PomodoroSession['platform'];
  }): PomodoroSession {
    // End any dangling active session cleanly
    for (const s of this.state.pomodoroSessions) {
      if (!s.endedAt) s.endedAt = new Date().toISOString();
    }
    const session: PomodoroSession = {
      id: randomUUID(),
      taskId: input.taskId ?? null,
      taskTitle: input.taskTitle ?? null,
      workMinutes: input.workMinutes ?? this.state.settings.pomodoroWorkMinutes,
      breakMinutes: input.breakMinutes ?? this.state.settings.pomodoroBreakMinutes,
      startedAt: new Date().toISOString(),
      endedAt: null,
      completed: false,
      soundPreset: input.soundPreset ?? this.state.settings.defaultNoisePreset,
      platform: input.platform ?? 'windows',
    };
    this.state.pomodoroSessions.unshift(session);
    this.persist();
    return session;
  }

  completePomodoro(id: string, completed = true): PomodoroSession | null {
    const session = this.state.pomodoroSessions.find((s) => s.id === id);
    if (!session) return null;
    session.endedAt = new Date().toISOString();
    session.completed = completed;
    this.persist();
    return session;
  }

  isPomodoroActive(): boolean {
    return this.state.pomodoroSessions.some((s) => s.endedAt === null);
  }

  // --- Block Rules & Strict Mode ---
  private strictLocked(): boolean {
    return isStrictModeLocked(this.state.strictMode, new Date());
  }

  createBlockRule(input: Omit<BlockRule, 'id' | 'createdAt'>): BlockRule {
    const rule: BlockRule = {
      ...input,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.state.blockRules.push(rule);
    this.persist();
    return rule;
  }

  updateBlockRule(
    id: string,
    patch: Partial<BlockRule>
  ): { ok: true; rule: BlockRule } | { ok: false; error: string; status: number } {
    const idx = this.state.blockRules.findIndex((r) => r.id === id);
    if (idx === -1) return { ok: false, error: 'Rule not found', status: 404 };

    const existing = this.state.blockRules[idx];
    const loosening =
      patch.enabled === false ||
      patch.strictMode === false ||
      (patch.targets && patch.targets.length < existing.targets.length);

    if (this.strictLocked() && existing.strictMode && loosening) {
      return {
        ok: false,
        error: 'Strict Mode is active: cannot disable or weaken strict block rules until unlocked.',
        status: 423,
      };
    }

    const updated: BlockRule = { ...existing, ...patch, id };
    this.state.blockRules[idx] = updated;
    this.persist();
    return { ok: true, rule: updated };
  }

  deleteBlockRule(id: string): { ok: true } | { ok: false; error: string; status: number } {
    const existing = this.state.blockRules.find((r) => r.id === id);
    if (!existing) return { ok: false, error: 'Rule not found', status: 404 };
    if (this.strictLocked() && existing.strictMode) {
      return {
        ok: false,
        error: 'Strict Mode is active: cannot delete strict block rules until unlocked.',
        status: 423,
      };
    }
    this.state.blockRules = this.state.blockRules.filter((r) => r.id !== id);
    this.persist();
    return { ok: true };
  }

  enableStrictMode(input: {
    lockType: StrictModeState['lockType'];
    durationMinutes?: number;
    preventUninstall?: boolean;
  }): StrictModeState {
    const lockedUntil =
      input.lockType === 'timer'
        ? new Date(Date.now() + Math.max(1, input.durationMinutes ?? 60) * 60_000).toISOString()
        : null;

    this.state.strictMode = {
      ...this.state.strictMode,
      active: true,
      lockType: input.lockType,
      lockedUntil,
      challengeCode: generateChallengeCode(16),
      preventUninstall: input.preventUninstall ?? this.state.strictMode.preventUninstall,
    };
    this.persist();
    return this.state.strictMode;
  }

  unlockStrictMode(challengeCode?: string): { ok: boolean; error?: string; state: StrictModeState } {
    if (!this.strictLocked()) {
      this.state.strictMode.active = false;
      this.state.strictMode.lockedUntil = null;
      this.persist();
      return { ok: true, state: this.state.strictMode };
    }

    if (
      this.state.strictMode.lockType === 'challenge' &&
      challengeCode &&
      challengeCode.trim().toUpperCase() === this.state.strictMode.challengeCode
    ) {
      this.state.strictMode.active = false;
      this.state.strictMode.lockedUntil = null;
      this.persist();
      return { ok: true, state: this.state.strictMode };
    }

    return {
      ok: false,
      error:
        this.state.strictMode.lockType === 'timer'
          ? `Strict Mode locked until ${this.state.strictMode.lockedUntil}`
          : 'Invalid challenge code.',
      state: this.state.strictMode,
    };
  }

  updateStrictAlarm(patch: Partial<StrictModeState['strictAlarm']>): StrictModeState {
    this.state.strictMode.strictAlarm = {
      ...this.state.strictMode.strictAlarm,
      ...patch,
    };
    this.persist();
    return this.state.strictMode;
  }

  // --- Usage & Evaluation ---
  recordUsage(input: {
    platform: UsageEntry['platform'];
    target: string;
    displayName?: string;
    category?: UsageEntry['category'];
    addSeconds?: number;
    addLaunches?: number;
    addBlockedAttempts?: number;
  }): UsageEntry {
    const today = formatDateKey(new Date());
    const norm = normalizeTarget(input.target);
    let entry = this.state.usageEntries.find(
      (u) => u.date === today && u.platform === input.platform && u.target === norm
    );
    const nowIso = new Date().toISOString();
    if (!entry) {
      entry = {
        id: randomUUID(),
        date: today,
        platform: input.platform,
        target: norm,
        displayName: input.displayName ?? norm,
        category: input.category ?? 'neutral',
        activeSeconds: 0,
        launches: 0,
        blockedAttempts: 0,
        updatedAt: nowIso,
      };
      this.state.usageEntries.push(entry);
    }
    entry.activeSeconds += Math.max(0, input.addSeconds ?? 0);
    entry.launches += Math.max(0, input.addLaunches ?? 0);
    entry.blockedAttempts += Math.max(0, input.addBlockedAttempts ?? 0);
    entry.updatedAt = nowIso;
    this.persist();
    return entry;
  }

  evaluateTarget(input: {
    platform: UsageEntry['platform'];
    target: string;
    pageText?: string;
    currentLocation?: string | null;
  }) {
    const result = evaluateBlockRules(this.state.blockRules, {
      now: new Date(),
      platform: input.platform,
      target: input.target,
      pageText: input.pageText,
      pomodoroActive: this.isPomodoroActive() && this.state.settings.blockDuringPomodoro,
      usageEntries: this.state.usageEntries,
      tasks: this.state.tasks,
      currentLocation: input.currentLocation,
    });
    if (result.blocked) {
      this.recordUsage({
        platform: input.platform,
        target: input.target,
        category: 'distracting',
        addBlockedAttempts: 1,
      });
    }
    return result;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    this.persist();
    return this.state.settings;
  }
}

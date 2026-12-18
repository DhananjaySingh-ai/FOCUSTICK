import { randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeNextDueDate,
  evaluateBlockRules,
  formatDateKey,
  generateChallengeCode,
  isStrictModeLocked,
  isValidHostname,
  normalizeTarget,
  parseNaturalTaskInput,
  type AlarmChallengeType,
  type AlarmItem,
  type AlarmSound,
  type AppSettings,
  type BlockMode,
  type BlockRule,
  type BlockTargetType,
  type FocusTickSnapshot,
  type HabitItem,
  type NoisePreset,
  type Platform,
  type PomodoroSession,
  type Priority,
  type RecurrenceRule,
  type StrictModeState,
  type TaskItem,
  type TaskList,
  type UsageEntry,
} from '@focustick/core';

export class ValidationError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ValidationError';
    this.status = status;
  }
}

interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): unknown;
}
interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}
interface NodeSqliteModule {
  DatabaseSync: new (location: string) => SqliteDatabase;
}

function loadNodeSqlite(): NodeSqliteModule | null {
  try {
    const getBuiltin = (process as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
    if (typeof getBuiltin === 'function') {
      const mod = getBuiltin('node:sqlite') as NodeSqliteModule | undefined;
      if (mod && typeof mod.DatabaseSync === 'function') return mod;
    }
  } catch {
    // Fallback to atomic JSON file storage when node:sqlite is unavailable (e.g. Electron 34 / Node 20)
  }
  return null;
}

const VALID_PRIORITIES = new Set<Priority>([0, 1, 2, 3]);
const VALID_RECURRENCES = new Set<RecurrenceRule>(['none', 'daily', 'weekdays', 'weekly', 'monthly']);
const VALID_PLATFORMS = new Set<Platform>(['windows', 'android', 'extension', 'all']);
const VALID_USAGE_PLATFORMS = new Set<UsageEntry['platform']>(['windows', 'android', 'extension']);
const VALID_USAGE_CATEGORIES = new Set<UsageEntry['category']>(['productive', 'neutral', 'distracting']);
const VALID_NOISE_PRESETS = new Set<NoisePreset>(['none', 'rain', 'brown', 'forest', 'cafe']);
const VALID_ALARM_SOUNDS = new Set<AlarmSound>(['chime', 'bell', 'pulse', 'strict']);
const VALID_ALARM_CHALLENGES = new Set<AlarmChallengeType>(['none', 'math', 'typing']);
const VALID_BLOCK_TYPES = new Set<BlockTargetType>(['app', 'website', 'shorts_reels', 'keyword', 'adult_content']);
const VALID_BLOCK_MODES = new Set<BlockMode>([
  'always',
  'schedule',
  'daily_limit',
  'launch_limit',
  'goal_based',
  'pomodoro_only',
]);
const MODE_STRICTNESS: Record<BlockMode, number> = {
  always: 5,
  goal_based: 4,
  schedule: 3,
  daily_limit: 2,
  launch_limit: 2,
  pomodoro_only: 1,
};
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertString(val: unknown, field: string, maxLen: number, allowEmpty = false): string {
  if (typeof val !== 'string') throw new ValidationError(`${field} must be a string`);
  const trimmed = val.trim();
  if (!allowEmpty && !trimmed) throw new ValidationError(`${field} is required`);
  if (trimmed.length > maxLen) throw new ValidationError(`${field} exceeds max length of ${maxLen}`);
  return trimmed;
}

function assertFiniteNumber(val: unknown, field: string, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ValidationError(`${field} must be a finite number`);
  }
  if (val < min || val > max) {
    throw new ValidationError(`${field} must be between ${min} and ${max}`);
  }
  return val;
}

function isValidDateKey(key: unknown): key is string {
  if (typeof key !== 'string' || UNSAFE_KEYS.has(key)) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function isValidTimeHHMM(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const m = /^(\d{2}):(\d{2})$/.exec(val);
  if (!m) return false;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h >= 0 && h <= 23 && mi >= 0 && mi <= 59;
}

function isSafeSyncUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function sanitizeTargets(type: BlockTargetType, rawTargets: unknown): string[] {
  if (!Array.isArray(rawTargets)) {
    throw new ValidationError('targets must be an array of strings');
  }
  if (rawTargets.length > 200) {
    throw new ValidationError('targets exceeds max count of 200');
  }
  const cleaned: string[] = [];
  for (const item of rawTargets) {
    if (typeof item !== 'string') throw new ValidationError('Each target must be a string');
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (/[\r\n\0]/.test(trimmed)) {
      throw new ValidationError('Targets must not contain newlines or control characters');
    }
    if (trimmed.length > 255) {
      throw new ValidationError('Target exceeds max length of 255');
    }
    if (type === 'website') {
      const host = normalizeTarget(trimmed);
      if (!isValidHostname(host)) {
        throw new ValidationError(`Invalid website hostname: ${trimmed}`);
      }
      cleaned.push(host);
    } else {
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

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
    alarms: [],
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
      notificationsEnabled: true,
      taskRemindersEnabled: true,
      habitRemindersEnabled: true,
      alarmSoundEnabled: true,
    },
    updatedAt: now,
  };
}

export class FocusTickStore {
  private db: SqliteDatabase | null = null;
  private jsonFilePath: string | null = null;
  private state: FocusTickSnapshot;
  private failedUnlockAttempts: number[] = [];

  constructor(dbPath: string) {
    const isMemory = dbPath === ':memory:';
    if (!isMemory) {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    const sqliteMod = loadNodeSqlite();
    if (sqliteMod) {
      this.db = new sqliteMod.DatabaseSync(dbPath);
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
        this.migrateState();
      } else {
        this.state = createDefaultSnapshot();
        this.persist();
      }
      this.pruneOldUsageEntries();
    } else if (!isMemory) {
      this.jsonFilePath = dbPath.endsWith('.json') ? dbPath : `${dbPath}.json`;
      if (fs.existsSync(this.jsonFilePath)) {
        this.state = JSON.parse(fs.readFileSync(this.jsonFilePath, 'utf8')) as FocusTickSnapshot;
        this.migrateState();
      } else {
        this.state = createDefaultSnapshot();
        this.persist();
      }
    } else {
      this.state = createDefaultSnapshot();
    }
  }

  private migrateState(): void {
    if (!Array.isArray(this.state.alarms)) {
      this.state.alarms = [];
    }
    const s = this.state.settings as Partial<AppSettings>;
    if (s.notificationsEnabled === undefined) s.notificationsEnabled = true;
    if (s.taskRemindersEnabled === undefined) s.taskRemindersEnabled = true;
    if (s.habitRemindersEnabled === undefined) s.habitRemindersEnabled = true;
    if (s.alarmSoundEnabled === undefined) s.alarmSoundEnabled = true;
  }

  private persist(): void {
    this.state.updatedAt = new Date().toISOString();
    const serialized = JSON.stringify(this.state);
    if (this.db) {
      this.db
        .prepare(
          `INSERT INTO snapshots (id, payload, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`
        )
        .run('main', serialized, this.state.updatedAt);
    } else if (this.jsonFilePath) {
      const tmpPath = `${this.jsonFilePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, serialized, 'utf8');
      fs.renameSync(tmpPath, this.jsonFilePath);
    }
  }

  close(): void {
    this.db?.close();
    this.db = null;
  }

  getSnapshot(): FocusTickSnapshot {
    return structuredClone(this.state);
  }

  getExtensionStatus(): { shortsEnabled: boolean; strictModeActive: boolean; pomodoroActive: boolean } {
    return {
      shortsEnabled: this.state.blockRules.some((r) => r.enabled && r.type === 'shorts_reels'),
      strictModeActive: this.strictLocked(),
      pomodoroActive: this.isPomodoroActive(),
    };
  }

  // --- Lists ---
  createList(input: { name: string; color?: string; folderName?: string }): TaskList {
    const name = assertString(input?.name, 'List name', 120);
    const color = typeof input.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(input.color)
      ? input.color
      : '#6366f1';
    const folderName =
      typeof input.folderName === 'string' && input.folderName.trim()
        ? assertString(input.folderName, 'Folder name', 80)
        : undefined;
    const list: TaskList = {
      id: randomUUID(),
      name,
      color,
      folderName,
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
    const rawInput =
      input.rawInput !== undefined ? assertString(input.rawInput, 'rawInput', 500, true) : undefined;
    const parsed = rawInput ? parseNaturalTaskInput(rawInput, now) : null;
    const nowIso = now.toISOString();

    const listId = input.listId !== undefined ? assertString(input.listId, 'listId', 128) : 'inbox';
    if (!this.state.lists.some((l) => l.id === listId)) {
      throw new ValidationError(`Unknown listId: ${listId}`);
    }

    const title =
      input.title !== undefined
        ? assertString(input.title, 'title', 300)
        : assertString(parsed?.title || 'Untitled Task', 'title', 300);
    const notes = input.notes !== undefined ? assertString(input.notes, 'notes', 10_000, true) : '';
    const priority = input.priority ?? parsed?.priority ?? 0;
    if (!VALID_PRIORITIES.has(priority)) {
      throw new ValidationError('priority must be 0, 1, 2, or 3');
    }
    const recurrence = input.recurrence ?? parsed?.recurrence ?? 'none';
    if (!VALID_RECURRENCES.has(recurrence)) {
      throw new ValidationError('Invalid recurrence rule');
    }
    const durationMinutes =
      input.durationMinutes !== undefined
        ? Math.round(assertFiniteNumber(input.durationMinutes, 'durationMinutes', 5, 1440))
        : (parsed?.durationMinutes ?? 30);

    let tags: string[] = parsed?.tags ?? [];
    if (input.tags !== undefined) {
      if (!Array.isArray(input.tags) || input.tags.length > 20) {
        throw new ValidationError('tags must be an array of at most 20 strings');
      }
      tags = input.tags.map((t) => assertString(t, 'tag', 40));
    }

    let subtasks: TaskItem['subtasks'] = [];
    if (input.subtasks !== undefined) {
      if (!Array.isArray(input.subtasks) || input.subtasks.length > 100) {
        throw new ValidationError('subtasks must be an array of at most 100 items');
      }
      subtasks = input.subtasks.map((s) => ({
        id: randomUUID(),
        title: assertString(s?.title, 'subtask title', 200),
        done: Boolean(s?.done),
      }));
    }

    const task: TaskItem = {
      id: randomUUID(),
      listId,
      title,
      notes,
      priority,
      tags,
      subtasks,
      dueAt: input.dueAt !== undefined ? (input.dueAt === null ? null : assertString(input.dueAt, 'dueAt', 64)) : (parsed?.dueAt ?? null),
      durationMinutes,
      reminderAt:
        input.reminderAt !== undefined
          ? (input.reminderAt === null ? null : assertString(input.reminderAt, 'reminderAt', 64))
          : (parsed?.dueAt ?? null),
      constantReminder: Boolean(input.constantReminder ?? parsed?.constantReminder ?? false),
      locationReminder:
        input.locationReminder === undefined || input.locationReminder === null
          ? null
          : assertString(input.locationReminder, 'locationReminder', 120, true) || null,
      recurrence,
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.tasks.unshift(task);
    this.persist();
    return task;
  }

  updateTask(id: string, patch: Record<string, unknown>): TaskItem | null {
    const idx = this.state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const current = this.state.tasks[idx];
    const next: TaskItem = { ...current };

    if ('listId' in patch) {
      const lid = assertString(patch.listId, 'listId', 128);
      if (!this.state.lists.some((l) => l.id === lid)) {
        throw new ValidationError(`Unknown listId: ${lid}`);
      }
      next.listId = lid;
    }
    if ('title' in patch) next.title = assertString(patch.title, 'title', 300);
    if ('notes' in patch) next.notes = assertString(patch.notes, 'notes', 10_000, true);
    if ('priority' in patch) {
      if (!VALID_PRIORITIES.has(patch.priority as Priority)) {
        throw new ValidationError('priority must be 0, 1, 2, or 3');
      }
      next.priority = patch.priority as Priority;
    }
    if ('tags' in patch) {
      if (!Array.isArray(patch.tags) || patch.tags.length > 20) {
        throw new ValidationError('tags must be an array of at most 20 strings');
      }
      next.tags = patch.tags.map((t) => assertString(t, 'tag', 40));
    }
    if ('subtasks' in patch) {
      if (!Array.isArray(patch.subtasks) || patch.subtasks.length > 100) {
        throw new ValidationError('subtasks must be an array of at most 100 items');
      }
      next.subtasks = patch.subtasks.map((s) => {
        const obj = s as { id?: unknown; title?: unknown; done?: unknown };
        return {
          id: typeof obj?.id === 'string' && obj.id.length <= 128 ? obj.id : randomUUID(),
          title: assertString(obj?.title, 'subtask title', 200),
          done: Boolean(obj?.done),
        };
      });
    }
    if ('dueAt' in patch) {
      next.dueAt = patch.dueAt === null ? null : assertString(patch.dueAt, 'dueAt', 64);
    }
    if ('durationMinutes' in patch) {
      next.durationMinutes = Math.round(assertFiniteNumber(patch.durationMinutes, 'durationMinutes', 5, 1440));
    }
    if ('reminderAt' in patch) {
      next.reminderAt = patch.reminderAt === null ? null : assertString(patch.reminderAt, 'reminderAt', 64);
    }
    if ('constantReminder' in patch) next.constantReminder = Boolean(patch.constantReminder);
    if ('locationReminder' in patch) {
      next.locationReminder =
        patch.locationReminder === null
          ? null
          : assertString(patch.locationReminder, 'locationReminder', 120, true) || null;
    }
    if ('recurrence' in patch) {
      if (!VALID_RECURRENCES.has(patch.recurrence as RecurrenceRule)) {
        throw new ValidationError('Invalid recurrence rule');
      }
      next.recurrence = patch.recurrence as RecurrenceRule;
    }

    next.updatedAt = new Date().toISOString();
    this.state.tasks[idx] = next;
    this.persist();
    return next;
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
    const name = assertString(input?.name, 'Habit name', 120);
    const targetPerDay =
      input.targetPerDay !== undefined
        ? Math.round(assertFiniteNumber(input.targetPerDay, 'targetPerDay', 1, 100))
        : 1;
    const reminderTime =
      input.reminderTime === undefined || input.reminderTime === null
        ? null
        : isValidTimeHHMM(input.reminderTime)
        ? input.reminderTime
        : (() => {
            throw new ValidationError('reminderTime must be HH:mm');
          })();

    const habit: HabitItem = {
      id: randomUUID(),
      name,
      color: typeof input.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(input.color)
        ? input.color
        : '#10b981',
      frequency: input.frequency && ['daily', 'weekly', 'custom'].includes(input.frequency)
        ? input.frequency
        : 'daily',
      targetDays: Array.isArray(input.targetDays)
        ? input.targetDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        : [0, 1, 2, 3, 4, 5, 6],
      targetPerDay,
      reminderTime,
      logs: {},
      createdAt: new Date().toISOString(),
      archived: false,
    };
    this.state.habits.push(habit);
    this.persist();
    return habit;
  }

  checkInHabit(id: string, dateKey: string, delta = 1): HabitItem | null {
    if (!isValidDateKey(dateKey)) {
      throw new ValidationError('dateKey must be a valid YYYY-MM-DD date');
    }
    const safeDelta = assertFiniteNumber(delta, 'delta', -100, 100);
    const habit = this.state.habits.find((h) => h.id === id);
    if (!habit) return null;
    const prev = Object.prototype.hasOwnProperty.call(habit.logs, dateKey) ? habit.logs[dateKey] : 0;
    const next = Math.max(0, Math.round(prev + safeDelta));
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

  // --- Alarms ---
  createAlarm(input: Record<string, unknown>): AlarmItem {
    const label = assertString(input?.label ?? 'Focus Alarm', 'Alarm label', 120);
    if (!isValidTimeHHMM(input?.time)) {
      throw new ValidationError('Alarm time must be HH:mm');
    }
    const rawDays = input.days ?? [];
    if (!Array.isArray(rawDays)) {
      throw new ValidationError('days must be an array of weekday integers (0-6)');
    }
    const days = Array.from(
      new Set(rawDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))
    ).sort();
    const sound = (input.sound ?? 'chime') as AlarmSound;
    if (!VALID_ALARM_SOUNDS.has(sound)) {
      throw new ValidationError('Invalid alarm sound');
    }
    const challengeType = (input.challengeType ?? 'none') as AlarmChallengeType;
    if (!VALID_ALARM_CHALLENGES.has(challengeType)) {
      throw new ValidationError('Invalid alarm challengeType');
    }
    const snoozeMinutes =
      input.snoozeMinutes !== undefined
        ? Math.round(assertFiniteNumber(input.snoozeMinutes, 'snoozeMinutes', 1, 60))
        : 5;

    const alarm: AlarmItem = {
      id: randomUUID(),
      label,
      time: input.time,
      days,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
      sound,
      challengeType,
      snoozeMinutes,
      snoozedUntil: null,
      lastTriggeredDate: null,
      createdAt: new Date().toISOString(),
    };
    this.state.alarms.push(alarm);
    this.persist();
    return alarm;
  }

  updateAlarm(id: string, patch: Record<string, unknown>): AlarmItem | null {
    const idx = this.state.alarms.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const existing = this.state.alarms[idx];

    if (this.strictLocked() && existing.enabled && existing.challengeType !== 'none') {
      if (
        patch.enabled === false ||
        ('time' in patch && patch.time !== existing.time) ||
        ('challengeType' in patch && patch.challengeType === 'none')
      ) {
        throw new ValidationError(
          'Strict Mode is active: cannot disable or weaken a challenge alarm until unlocked.',
          423
        );
      }
    }

    const next: AlarmItem = { ...existing };
    if ('label' in patch) next.label = assertString(patch.label, 'Alarm label', 120);
    if ('time' in patch) {
      if (!isValidTimeHHMM(patch.time)) throw new ValidationError('Alarm time must be HH:mm');
      next.time = patch.time;
      next.snoozedUntil = null;
      next.lastTriggeredDate = null;
    }
    if ('days' in patch) {
      if (!Array.isArray(patch.days)) throw new ValidationError('days must be an array');
      next.days = Array.from(
        new Set(
          patch.days.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ).sort();
    }
    if ('enabled' in patch) {
      next.enabled = Boolean(patch.enabled);
      if (!next.enabled) next.snoozedUntil = null;
      else next.lastTriggeredDate = null;
    }
    if ('sound' in patch) {
      if (!VALID_ALARM_SOUNDS.has(patch.sound as AlarmSound)) {
        throw new ValidationError('Invalid alarm sound');
      }
      next.sound = patch.sound as AlarmSound;
    }
    if ('challengeType' in patch) {
      if (!VALID_ALARM_CHALLENGES.has(patch.challengeType as AlarmChallengeType)) {
        throw new ValidationError('Invalid alarm challengeType');
      }
      next.challengeType = patch.challengeType as AlarmChallengeType;
    }
    if ('snoozeMinutes' in patch) {
      next.snoozeMinutes = Math.round(assertFiniteNumber(patch.snoozeMinutes, 'snoozeMinutes', 1, 60));
    }

    this.state.alarms[idx] = next;
    this.persist();
    return next;
  }

  snoozeAlarm(id: string): AlarmItem | null {
    const alarm = this.state.alarms.find((a) => a.id === id);
    if (!alarm) return null;
    alarm.lastTriggeredDate = formatDateKey(new Date());
    alarm.snoozedUntil = new Date(Date.now() + alarm.snoozeMinutes * 60_000).toISOString();
    this.persist();
    return alarm;
  }

  dismissAlarm(id: string): AlarmItem | null {
    const alarm = this.state.alarms.find((a) => a.id === id);
    if (!alarm) return null;
    alarm.lastTriggeredDate = formatDateKey(new Date());
    alarm.snoozedUntil = null;
    if (alarm.days.length === 0) {
      alarm.enabled = false;
    }
    this.persist();
    return alarm;
  }

  deleteAlarm(id: string): boolean {
    const existing = this.state.alarms.find((a) => a.id === id);
    if (!existing) return false;
    if (this.strictLocked() && existing.enabled && existing.challengeType !== 'none') {
      throw new ValidationError(
        'Strict Mode is active: cannot delete an enabled challenge alarm until unlocked.',
        423
      );
    }
    this.state.alarms = this.state.alarms.filter((a) => a.id !== id);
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
    const workMinutes =
      input.workMinutes !== undefined
        ? Math.round(assertFiniteNumber(input.workMinutes, 'workMinutes', 1, 180))
        : this.state.settings.pomodoroWorkMinutes;
    const breakMinutes =
      input.breakMinutes !== undefined
        ? Math.round(assertFiniteNumber(input.breakMinutes, 'breakMinutes', 1, 60))
        : this.state.settings.pomodoroBreakMinutes;
    const soundPreset = input.soundPreset ?? this.state.settings.defaultNoisePreset;
    if (!VALID_NOISE_PRESETS.has(soundPreset)) {
      throw new ValidationError('Invalid soundPreset');
    }
    const platform = input.platform ?? 'windows';
    if (!VALID_PLATFORMS.has(platform)) {
      throw new ValidationError('Invalid platform');
    }
    const taskId =
      input.taskId === undefined || input.taskId === null
        ? null
        : assertString(input.taskId, 'taskId', 128);
    const taskTitle =
      input.taskTitle === undefined || input.taskTitle === null
        ? null
        : assertString(input.taskTitle, 'taskTitle', 300);

    // End any dangling active session cleanly
    for (const s of this.state.pomodoroSessions) {
      if (!s.endedAt) s.endedAt = new Date().toISOString();
    }
    const session: PomodoroSession = {
      id: randomUUID(),
      taskId,
      taskTitle,
      workMinutes,
      breakMinutes,
      startedAt: new Date().toISOString(),
      endedAt: null,
      completed: false,
      soundPreset,
      platform,
    };
    this.state.pomodoroSessions.unshift(session);
    this.persist();
    return session;
  }

  completePomodoro(id: string, completed = true): PomodoroSession | null {
    const session = this.state.pomodoroSessions.find((s) => s.id === id);
    if (!session) return null;
    session.endedAt = new Date().toISOString();
    session.completed = Boolean(completed);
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

  createBlockRule(input: Record<string, unknown>): BlockRule {
    const name = assertString(input?.name, 'Rule name', 120);
    if (!VALID_BLOCK_TYPES.has(input.type as BlockTargetType)) {
      throw new ValidationError('Invalid block rule type');
    }
    if (!VALID_BLOCK_MODES.has(input.mode as BlockMode)) {
      throw new ValidationError('Invalid block rule mode');
    }
    const platform = (input.platform ?? 'all') as Platform;
    if (!VALID_PLATFORMS.has(platform)) {
      throw new ValidationError('Invalid platform');
    }
    const type = input.type as BlockTargetType;
    const mode = input.mode as BlockMode;
    const targets = sanitizeTargets(type, input.targets ?? []);

    const rule: BlockRule = {
      id: randomUUID(),
      name,
      type,
      targets,
      mode,
      platform,
      schedule:
        mode === 'schedule' && input.schedule && typeof input.schedule === 'object'
          ? {
              days: Array.isArray((input.schedule as { days?: unknown }).days)
                ? (input.schedule as { days: number[] }).days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
                : [1, 2, 3, 4, 5],
              startTime: isValidTimeHHMM((input.schedule as { startTime?: unknown }).startTime)
                ? (input.schedule as { startTime: string }).startTime
                : '09:00',
              endTime: isValidTimeHHMM((input.schedule as { endTime?: unknown }).endTime)
                ? (input.schedule as { endTime: string }).endTime
                : '17:00',
            }
          : undefined,
      dailyLimitMinutes:
        mode === 'daily_limit'
          ? Math.round(assertFiniteNumber(input.dailyLimitMinutes ?? 15, 'dailyLimitMinutes', 1, 1440))
          : undefined,
      launchLimitCount:
        mode === 'launch_limit'
          ? Math.round(assertFiniteNumber(input.launchLimitCount ?? 5, 'launchLimitCount', 1, 500))
          : undefined,
      goalConfig:
        mode === 'goal_based' && input.goalConfig && typeof input.goalConfig === 'object'
          ? {
              requiredProductiveMinutes: Math.round(
                assertFiniteNumber(
                  (input.goalConfig as { requiredProductiveMinutes?: unknown }).requiredProductiveMinutes ?? 30,
                  'requiredProductiveMinutes',
                  1,
                  1440
                )
              ),
              requiredTasksCompleted: Math.round(
                assertFiniteNumber(
                  (input.goalConfig as { requiredTasksCompleted?: unknown }).requiredTasksCompleted ?? 1,
                  'requiredTasksCompleted',
                  0,
                  100
                )
              ),
              rewardMinutes: Math.round(
                assertFiniteNumber(
                  (input.goalConfig as { rewardMinutes?: unknown }).rewardMinutes ?? 15,
                  'rewardMinutes',
                  1,
                  1440
                )
              ),
              productiveTargets: Array.isArray((input.goalConfig as { productiveTargets?: unknown }).productiveTargets)
                ? (input.goalConfig as { productiveTargets: unknown[] }).productiveTargets
                    .filter((t): t is string => typeof t === 'string')
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .slice(0, 50)
                : [],
            }
          : undefined,
      locationTrigger:
        typeof input.locationTrigger === 'string' && input.locationTrigger.trim()
          ? assertString(input.locationTrigger, 'locationTrigger', 120)
          : null,
      strictMode: Boolean(input.strictMode),
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
      createdAt: new Date().toISOString(),
    };
    this.state.blockRules.push(rule);
    this.persist();
    return rule;
  }

  updateBlockRule(
    id: string,
    patch: Record<string, unknown>
  ): { ok: true; rule: BlockRule } | { ok: false; error: string; status: number } {
    const idx = this.state.blockRules.findIndex((r) => r.id === id);
    if (idx === -1) return { ok: false, error: 'Rule not found', status: 404 };

    const existing = this.state.blockRules[idx];
    const nextType = 'type' in patch ? (patch.type as BlockTargetType) : existing.type;
    if (!VALID_BLOCK_TYPES.has(nextType)) {
      throw new ValidationError('Invalid block rule type');
    }
    const nextMode = 'mode' in patch ? (patch.mode as BlockMode) : existing.mode;
    if (!VALID_BLOCK_MODES.has(nextMode)) {
      throw new ValidationError('Invalid block rule mode');
    }
    const nextPlatform = 'platform' in patch ? (patch.platform as Platform) : existing.platform;
    if (!VALID_PLATFORMS.has(nextPlatform)) {
      throw new ValidationError('Invalid platform');
    }
    const nextTargets = 'targets' in patch ? sanitizeTargets(nextType, patch.targets) : existing.targets;
    const nextEnabled = 'enabled' in patch ? Boolean(patch.enabled) : existing.enabled;
    const nextStrictMode = 'strictMode' in patch ? Boolean(patch.strictMode) : existing.strictMode;
    const nextDailyLimit =
      'dailyLimitMinutes' in patch
        ? Math.round(assertFiniteNumber(patch.dailyLimitMinutes, 'dailyLimitMinutes', 1, 1440))
        : existing.dailyLimitMinutes;
    const nextLaunchLimit =
      'launchLimitCount' in patch
        ? Math.round(assertFiniteNumber(patch.launchLimitCount, 'launchLimitCount', 1, 500))
        : existing.launchLimitCount;

    if (this.strictLocked() && existing.strictMode) {
      const removedOrChangedTarget = existing.targets.some(
        (t) => !nextTargets.some((nt) => nt.toLowerCase() === t.toLowerCase())
      );
      const narrowedPlatform = existing.platform === 'all' && nextPlatform !== 'all';
      const weakenedMode = MODE_STRICTNESS[nextMode] < MODE_STRICTNESS[existing.mode];
      const raisedDailyLimit =
        existing.dailyLimitMinutes !== undefined &&
        nextDailyLimit !== undefined &&
        nextDailyLimit > existing.dailyLimitMinutes;
      const raisedLaunchLimit =
        existing.launchLimitCount !== undefined &&
        nextLaunchLimit !== undefined &&
        nextLaunchLimit > existing.launchLimitCount;

      if (
        !nextEnabled ||
        !nextStrictMode ||
        nextType !== existing.type ||
        removedOrChangedTarget ||
        narrowedPlatform ||
        weakenedMode ||
        raisedDailyLimit ||
        raisedLaunchLimit ||
        'schedule' in patch ||
        'goalConfig' in patch ||
        'locationTrigger' in patch
      ) {
        return {
          ok: false,
          error: 'Strict Mode is active: cannot disable or weaken strict block rules until unlocked.',
          status: 423,
        };
      }
    }

    const updated: BlockRule = {
      ...existing,
      name: 'name' in patch ? assertString(patch.name, 'Rule name', 120) : existing.name,
      type: nextType,
      mode: nextMode,
      platform: nextPlatform,
      targets: nextTargets,
      enabled: nextEnabled,
      strictMode: nextStrictMode,
      dailyLimitMinutes: nextDailyLimit,
      launchLimitCount: nextLaunchLimit,
      id,
    };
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
    if (this.strictLocked()) {
      throw new ValidationError('Strict Mode is already active', 423);
    }
    if (!['timer', 'challenge'].includes(input?.lockType)) {
      throw new ValidationError('Invalid strict mode lockType (supported: timer, challenge)');
    }
    const safeMinutes =
      input.durationMinutes !== undefined
        ? Math.round(assertFiniteNumber(input.durationMinutes, 'durationMinutes', 1, 10_080))
        : 60;
    const lockedUntil =
      input.lockType === 'timer'
        ? new Date(Date.now() + safeMinutes * 60_000).toISOString()
        : null;

    this.failedUnlockAttempts = [];
    this.state.strictMode = {
      ...this.state.strictMode,
      active: true,
      lockType: input.lockType,
      lockedUntil,
      challengeCode: generateChallengeCode(16),
      preventUninstall: input.preventUninstall ?? this.state.strictMode.preventUninstall,
    };
    this.persist();
    // NOTE: challengeCode is intentional typing friction displayed by the desktop UI
    // (not a cryptographic secret). It is returned on enable/snapshot and redacted on unlock errors.
    return this.state.strictMode;
  }

  unlockStrictMode(
    challengeCode?: string
  ): { ok: boolean; status: number; error?: string; state: Omit<StrictModeState, 'challengeCode'> } {
    const redact = (s: StrictModeState): Omit<StrictModeState, 'challengeCode'> => ({
      active: s.active,
      lockType: s.lockType,
      lockedUntil: s.lockedUntil,
      preventUninstall: s.preventUninstall,
      strictAlarm: s.strictAlarm,
    });

    if (!this.strictLocked()) {
      this.state.strictMode.active = false;
      this.state.strictMode.lockedUntil = null;
      this.failedUnlockAttempts = [];
      this.persist();
      return { ok: true, status: 200, state: redact(this.state.strictMode) };
    }

    const now = Date.now();
    this.failedUnlockAttempts = this.failedUnlockAttempts.filter((t) => now - t < 30_000);
    if (this.failedUnlockAttempts.length >= 5) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed unlock attempts. Please wait 30 seconds.',
        state: redact(this.state.strictMode),
      };
    }

    if (
      this.state.strictMode.lockType === 'challenge' &&
      typeof challengeCode === 'string' &&
      constantTimeEquals(challengeCode.trim().toUpperCase(), this.state.strictMode.challengeCode)
    ) {
      this.state.strictMode.active = false;
      this.state.strictMode.lockedUntil = null;
      this.failedUnlockAttempts = [];
      this.persist();
      return { ok: true, status: 200, state: redact(this.state.strictMode) };
    }

    this.failedUnlockAttempts.push(now);
    return {
      ok: false,
      status: 423,
      error:
        this.state.strictMode.lockType === 'timer'
          ? `Strict Mode locked until ${this.state.strictMode.lockedUntil}`
          : 'Invalid challenge code.',
      state: redact(this.state.strictMode),
    };
  }

  updateStrictAlarm(patch: Record<string, unknown>): StrictModeState {
    const existing = this.state.strictMode.strictAlarm;
    if (this.strictLocked() && existing.enabled) {
      if (
        patch.enabled === false ||
        ('time' in patch && patch.time !== existing.time) ||
        ('challengeType' in patch && patch.challengeType !== existing.challengeType)
      ) {
        throw new ValidationError(
          'Strict Mode is active: cannot disable or modify an enabled Strict Alarm until unlocked.',
          423
        );
      }
    }
    const next = { ...existing };
    if ('enabled' in patch) next.enabled = Boolean(patch.enabled);
    if ('time' in patch) {
      if (!isValidTimeHHMM(patch.time)) throw new ValidationError('Alarm time must be HH:mm');
      next.time = patch.time;
    }
    if ('challengeType' in patch) {
      if (patch.challengeType !== 'math' && patch.challengeType !== 'typing') {
        throw new ValidationError('Invalid alarm challengeType');
      }
      next.challengeType = patch.challengeType;
    }
    if ('lastDismissedDate' in patch) {
      if (patch.lastDismissedDate === null) next.lastDismissedDate = null;
      else if (isValidDateKey(patch.lastDismissedDate)) next.lastDismissedDate = patch.lastDismissedDate;
      else throw new ValidationError('lastDismissedDate must be YYYY-MM-DD or null');
    }
    this.state.strictMode.strictAlarm = next;
    this.persist();
    return this.state.strictMode;
  }

  pruneOldUsageEntries(maxAgeDays = 90): number {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Math.max(1, Math.floor(maxAgeDays)));
    const cutoffKey = formatDateKey(cutoff);
    const before = this.state.usageEntries.length;
    this.state.usageEntries = this.state.usageEntries.filter((u) => u.date >= cutoffKey);
    const removed = before - this.state.usageEntries.length;
    if (removed > 0) this.persist();
    return removed;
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
    if (!VALID_USAGE_PLATFORMS.has(input?.platform)) {
      throw new ValidationError('Invalid usage platform');
    }
    const rawTarget = assertString(input?.target, 'target', 500);
    const category = input.category ?? 'neutral';
    if (!VALID_USAGE_CATEGORIES.has(category)) {
      throw new ValidationError('Invalid usage category');
    }
    const addSeconds =
      input.addSeconds !== undefined ? assertFiniteNumber(input.addSeconds, 'addSeconds', 0, 86_400) : 0;
    const addLaunches =
      input.addLaunches !== undefined
        ? Math.round(assertFiniteNumber(input.addLaunches, 'addLaunches', 0, 10_000))
        : 0;
    const addBlockedAttempts =
      input.addBlockedAttempts !== undefined
        ? Math.round(assertFiniteNumber(input.addBlockedAttempts, 'addBlockedAttempts', 0, 10_000))
        : 0;

    const today = formatDateKey(new Date());
    const norm = normalizeTarget(rawTarget);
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
        displayName:
          typeof input.displayName === 'string' && input.displayName.trim()
            ? input.displayName.trim().slice(0, 120)
            : norm,
        category,
        activeSeconds: 0,
        launches: 0,
        blockedAttempts: 0,
        updatedAt: nowIso,
      };
      this.state.usageEntries.push(entry);
      this.pruneOldUsageEntries();
    }
    entry.activeSeconds += addSeconds;
    entry.launches += addLaunches;
    entry.blockedAttempts += addBlockedAttempts;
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
    if (!VALID_USAGE_PLATFORMS.has(input?.platform)) {
      throw new ValidationError('Invalid platform');
    }
    const target = assertString(input?.target, 'target', 2048);
    const pageText =
      typeof input.pageText === 'string' ? input.pageText.slice(0, 4096) : undefined;

    const result = evaluateBlockRules(this.state.blockRules, {
      now: new Date(),
      platform: input.platform,
      target,
      pageText,
      pomodoroActive: this.isPomodoroActive() && this.state.settings.blockDuringPomodoro,
      usageEntries: this.state.usageEntries,
      tasks: this.state.tasks,
      currentLocation: input.currentLocation,
    });
    if (result.blocked) {
      this.recordUsage({
        platform: input.platform,
        target,
        category: 'distracting',
        addBlockedAttempts: 1,
      });
    }
    return result;
  }

  updateSettings(patch: Record<string, unknown>): AppSettings {
    const next: AppSettings = { ...this.state.settings };
    if (this.strictLocked()) {
      if (
        patch.processBlockingEnabled === false ||
        patch.hostsBlockingEnabled === false ||
        patch.blockDuringPomodoro === false
      ) {
        throw new ValidationError('Strict Mode is active: cannot disable blocker protections.');
      }
    }
    if ('pomodoroWorkMinutes' in patch) {
      next.pomodoroWorkMinutes = Math.round(
        assertFiniteNumber(patch.pomodoroWorkMinutes, 'pomodoroWorkMinutes', 1, 180)
      );
    }
    if ('pomodoroBreakMinutes' in patch) {
      next.pomodoroBreakMinutes = Math.round(
        assertFiniteNumber(patch.pomodoroBreakMinutes, 'pomodoroBreakMinutes', 1, 60)
      );
    }
    if ('blockDuringPomodoro' in patch) next.blockDuringPomodoro = Boolean(patch.blockDuringPomodoro);
    if ('hostsBlockingEnabled' in patch) next.hostsBlockingEnabled = Boolean(patch.hostsBlockingEnabled);
    if ('processBlockingEnabled' in patch) next.processBlockingEnabled = Boolean(patch.processBlockingEnabled);
    if ('defaultNoisePreset' in patch) {
      if (!VALID_NOISE_PRESETS.has(patch.defaultNoisePreset as NoisePreset)) {
        throw new ValidationError('Invalid defaultNoisePreset');
      }
      next.defaultNoisePreset = patch.defaultNoisePreset as NoisePreset;
    }
    if ('syncServerUrl' in patch) {
      if (!isSafeSyncUrl(patch.syncServerUrl)) {
        throw new ValidationError('syncServerUrl must use https:// or http://127.0.0.1 / http://localhost');
      }
      next.syncServerUrl = patch.syncServerUrl;
    }
    if ('notificationsEnabled' in patch) next.notificationsEnabled = Boolean(patch.notificationsEnabled);
    if ('taskRemindersEnabled' in patch) next.taskRemindersEnabled = Boolean(patch.taskRemindersEnabled);
    if ('habitRemindersEnabled' in patch) next.habitRemindersEnabled = Boolean(patch.habitRemindersEnabled);
    if ('alarmSoundEnabled' in patch) next.alarmSoundEnabled = Boolean(patch.alarmSoundEnabled);
    this.state.settings = next;
    this.persist();
    return this.state.settings;
  }
}

export type Priority = 0 | 1 | 2 | 3; // 0: none, 1: low, 2: medium, 3: high/urgent

export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export type Platform = 'windows' | 'android' | 'extension' | 'all';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  folderName?: string;
  isDefault?: boolean;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  listId: string;
  title: string;
  notes: string;
  priority: Priority;
  tags: string[];
  subtasks: Subtask[];
  dueAt: string | null;
  durationMinutes: number;
  reminderAt: string | null;
  constantReminder: boolean;
  locationReminder?: string | null;
  recurrence: RecurrenceRule;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HabitItem {
  id: string;
  name: string;
  color: string;
  frequency: 'daily' | 'weekly' | 'custom';
  targetDays: number[]; // 0 (Sun) - 6 (Sat)
  targetPerDay: number;
  reminderTime: string | null; // HH:mm
  logs: Record<string, number>; // YYYY-MM-DD -> count
  createdAt: string;
  archived: boolean;
}

export type NoisePreset = 'none' | 'rain' | 'brown' | 'forest' | 'cafe';

export interface PomodoroSession {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  workMinutes: number;
  breakMinutes: number;
  startedAt: string;
  endedAt: string | null;
  completed: boolean;
  soundPreset: NoisePreset;
  platform: Platform;
}

export type BlockTargetType = 'app' | 'website' | 'shorts_reels' | 'keyword' | 'adult_content';

export type BlockMode =
  | 'always'
  | 'schedule'
  | 'daily_limit'
  | 'launch_limit'
  | 'goal_based'
  | 'pomodoro_only';

export interface ScheduleWindow {
  days: number[]; // 0-6
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface GoalConfig {
  requiredProductiveMinutes: number;
  requiredTasksCompleted: number;
  rewardMinutes: number;
  productiveTargets: string[];
}

export interface BlockRule {
  id: string;
  name: string;
  type: BlockTargetType;
  targets: string[]; // process names, package names, domains, or keywords
  mode: BlockMode;
  platform: Platform;
  schedule?: ScheduleWindow;
  dailyLimitMinutes?: number;
  launchLimitCount?: number;
  goalConfig?: GoalConfig;
  locationTrigger?: string | null;
  strictMode: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface StrictAlarmConfig {
  enabled: boolean;
  time: string; // HH:mm
  challengeType: 'math' | 'typing';
  lastDismissedDate: string | null;
}

export interface StrictModeState {
  active: boolean;
  lockType: 'timer' | 'challenge' | 'schedule';
  lockedUntil: string | null;
  challengeCode: string;
  preventUninstall: boolean;
  strictAlarm: StrictAlarmConfig;
}

export interface UsageEntry {
  id: string;
  date: string; // YYYY-MM-DD
  platform: 'windows' | 'android' | 'extension';
  target: string; // normalized app/domain
  displayName: string;
  category: 'productive' | 'neutral' | 'distracting';
  activeSeconds: number;
  launches: number;
  blockedAttempts: number;
  updatedAt: string;
}

export type AlarmSound = 'chime' | 'bell' | 'pulse' | 'strict';
export type AlarmChallengeType = 'none' | 'math' | 'typing';

export interface AlarmItem {
  id: string;
  label: string;
  time: string; // HH:mm
  days: number[]; // 0 (Sun) - 6 (Sat); empty = one-shot
  enabled: boolean;
  sound: AlarmSound;
  challengeType: AlarmChallengeType;
  snoozeMinutes: number;
  snoozedUntil: string | null;
  lastTriggeredDate: string | null; // YYYY-MM-DD
  createdAt: string;
}

export interface AppSettings {
  pomodoroWorkMinutes: number;
  pomodoroBreakMinutes: number;
  blockDuringPomodoro: boolean;
  hostsBlockingEnabled: boolean;
  processBlockingEnabled: boolean;
  defaultNoisePreset: NoisePreset;
  syncServerUrl: string;
  notificationsEnabled: boolean;
  taskRemindersEnabled: boolean;
  habitRemindersEnabled: boolean;
  alarmSoundEnabled: boolean;
}

export interface FocusTickSnapshot {
  lists: TaskList[];
  tasks: TaskItem[];
  habits: HabitItem[];
  alarms: AlarmItem[];
  pomodoroSessions: PomodoroSession[];
  blockRules: BlockRule[];
  strictMode: StrictModeState;
  usageEntries: UsageEntry[];
  settings: AppSettings;
  updatedAt: string;
}

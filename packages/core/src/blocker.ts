import type {
  BlockRule,
  ScheduleWindow,
  StrictModeState,
  TaskItem,
  UsageEntry,
} from './types.js';
import { formatDateKey } from './habits.js';

export interface BlockEvaluationContext {
  now: Date;
  platform: 'windows' | 'android' | 'extension';
  target: string; // app executable/package or full URL/domain
  pageText?: string; // optional title/keyword check
  pomodoroActive: boolean;
  usageEntries: UsageEntry[];
  tasks: TaskItem[];
  currentLocation?: string | null;
}

export interface BlockEvaluationResult {
  blocked: boolean;
  reason: string | null;
  matchedRule: BlockRule | null;
}

const DEFAULT_ADULT_KEYWORDS = [
  'porn',
  'xxx',
  'xvideos',
  'pornhub',
  'xnxx',
  'redtube',
  'onlyfans',
];

const SHORTS_REELS_PATTERNS = [
  /youtube\.com\/shorts/i,
  /youtu\.be\/shorts/i,
  /instagram\.com\/reels?/i,
  /facebook\.com\/reel/i,
  /fb\.watch/i,
  /tiktok\.com/i,
];

export function normalizeTarget(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return new URL(trimmed).hostname.replace(/^www\./, '');
    }
  } catch {
    // Fallback to raw string normalization
  }
  return trimmed.replace(/^www\./, '').replace(/\.exe$/, '');
}

export function isWithinSchedule(schedule: ScheduleWindow | undefined, now: Date): boolean {
  if (!schedule || !Array.isArray(schedule.days)) return false;
  if (!schedule.days.includes(now.getDay())) return false;

  const startMatch = /^(\d{2}):(\d{2})$/.exec(schedule.startTime ?? '');
  const endMatch = /^(\d{2}):(\d{2})$/.exec(schedule.endTime ?? '');
  if (!startMatch || !endMatch) return false;

  const sh = Number(startMatch[1]);
  const sm = Number(startMatch[2]);
  const eh = Number(endMatch[1]);
  const em = Number(endMatch[2]);
  if (sh > 23 || sm > 59 || eh > 23 || em > 59) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }
  // Overnight window (e.g. 22:00 - 06:00)
  return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
}

export function isValidHostname(raw: string): boolean {
  const clean = raw.trim().toLowerCase().replace(/^www\./, '');
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(clean);
}

export function matchesRuleTarget(rule: BlockRule, target: string, pageText?: string): boolean {
  const lowerTarget = target.toLowerCase();
  const normalizedInput = normalizeTarget(target);

  if (rule.type === 'shorts_reels') {
    return SHORTS_REELS_PATTERNS.some((re) => re.test(lowerTarget));
  }

  if (rule.type === 'adult_content') {
    const combined = `${lowerTarget} ${(pageText ?? '').toLowerCase()}`;
    const keywords = rule.targets.length > 0 ? rule.targets : DEFAULT_ADULT_KEYWORDS;
    return keywords.some((kw) => kw.trim() && combined.includes(kw.trim().toLowerCase()));
  }

  if (rule.type === 'keyword') {
    const combined = `${lowerTarget} ${(pageText ?? '').toLowerCase()}`;
    return rule.targets.some((kw) => kw.trim() && combined.includes(kw.trim().toLowerCase()));
  }

  return rule.targets.some((pattern) => {
    const normPattern = normalizeTarget(pattern);
    if (!normPattern) return false;
    if (rule.type === 'app') {
      return normalizedInput === normPattern;
    }
    return normalizedInput === normPattern || normalizedInput.endsWith(`.${normPattern}`);
  });
}

export function evaluateBlockRules(
  rules: BlockRule[],
  ctx: BlockEvaluationContext
): BlockEvaluationResult {
  const todayKey = formatDateKey(ctx.now);
  const normTarget = normalizeTarget(ctx.target);

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.platform !== 'all' && rule.platform !== ctx.platform) continue;
    if (rule.locationTrigger && ctx.currentLocation) {
      if (rule.locationTrigger.toLowerCase() !== ctx.currentLocation.toLowerCase()) continue;
    }

    if (!matchesRuleTarget(rule, ctx.target, ctx.pageText)) continue;

    if (rule.mode === 'always') {
      return { blocked: true, reason: `Blocked by "${rule.name}" (Always Block)`, matchedRule: rule };
    }

    if (rule.mode === 'pomodoro_only' && ctx.pomodoroActive) {
      return {
        blocked: true,
        reason: `Blocked during active Focus/Pomodoro session ("${rule.name}")`,
        matchedRule: rule,
      };
    }

    if (rule.mode === 'schedule' && isWithinSchedule(rule.schedule, ctx.now)) {
      return {
        blocked: true,
        reason: `Blocked during scheduled hours (${rule.schedule?.startTime}–${rule.schedule?.endTime})`,
        matchedRule: rule,
      };
    }

    const todayUsage = ctx.usageEntries.filter(
      (u) => u.date === todayKey && normalizeTarget(u.target) === normTarget
    );
    const totalMinutes = todayUsage.reduce((sum, u) => sum + u.activeSeconds / 60, 0);
    const totalLaunches = todayUsage.reduce((sum, u) => sum + u.launches, 0);

    if (rule.mode === 'daily_limit' && rule.dailyLimitMinutes !== undefined) {
      if (totalMinutes >= rule.dailyLimitMinutes) {
        return {
          blocked: true,
          reason: `Daily limit reached (${Math.floor(totalMinutes)}/${rule.dailyLimitMinutes} min)`,
          matchedRule: rule,
        };
      }
    }

    if (rule.mode === 'launch_limit' && rule.launchLimitCount !== undefined) {
      if (totalLaunches >= rule.launchLimitCount) {
        return {
          blocked: true,
          reason: `Daily launch limit reached (${totalLaunches}/${rule.launchLimitCount} opens)`,
          matchedRule: rule,
        };
      }
    }

    if (rule.mode === 'goal_based' && rule.goalConfig) {
      const productiveTargets = rule.goalConfig.productiveTargets.map(normalizeTarget);
      const productiveMinutes = ctx.usageEntries
        .filter(
          (u) =>
            u.date === todayKey &&
            (u.category === 'productive' || productiveTargets.includes(normalizeTarget(u.target)))
        )
        .reduce((sum, u) => sum + u.activeSeconds / 60, 0);

      const completedToday = ctx.tasks.filter(
        (t) => t.completedAt && formatDateKey(new Date(t.completedAt)) === todayKey
      ).length;

      const metMinutes = productiveMinutes >= rule.goalConfig.requiredProductiveMinutes;
      const metTasks = completedToday >= rule.goalConfig.requiredTasksCompleted;
      if (!metMinutes || !metTasks || totalMinutes >= rule.goalConfig.rewardMinutes) {
        return {
          blocked: true,
          reason: `Goal-based lock: complete ${rule.goalConfig.requiredTasksCompleted} tasks & ${rule.goalConfig.requiredProductiveMinutes} productive min to unlock ${rule.goalConfig.rewardMinutes}m`,
          matchedRule: rule,
        };
      }
    }
  }

  return { blocked: false, reason: null, matchedRule: null };
}

export function isStrictModeLocked(state: StrictModeState, now: Date = new Date()): boolean {
  if (!state.active) return false;
  if (state.lockType === 'timer' && state.lockedUntil) {
    const untilMs = new Date(state.lockedUntil).getTime();
    if (Number.isNaN(untilMs)) return true; // Fail closed on corrupted timestamp
    return untilMs > now.getTime();
  }
  return true;
}

export function generateChallengeCode(length = 16): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const safeLen = Math.max(8, Math.min(64, Math.floor(length)));
  const bytes = new Uint8Array(safeLen);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure random generator (Web Crypto API) is unavailable.');
  }
  let out = '';
  for (let i = 0; i < safeLen; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

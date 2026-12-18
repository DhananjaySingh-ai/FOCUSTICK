import type { AlarmItem } from './types.js';
import { formatDateKey } from './habits.js';

function parseHHMM(time: string): { hours: number; minutes: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/**
 * Returns true if the given alarm should ring right now (handles one-shot,
 * recurring weekday schedules, active snooze expiration, and same-day dedupe).
 */
export function isAlarmDue(alarm: AlarmItem, now: Date): boolean {
  if (!alarm.enabled) return false;

  // Check active snooze first
  if (alarm.snoozedUntil) {
    const snoozeMs = new Date(alarm.snoozedUntil).getTime();
    if (!Number.isNaN(snoozeMs)) {
      return now.getTime() >= snoozeMs;
    }
  }

  const parsed = parseHHMM(alarm.time);
  if (!parsed) return false;

  const todayKey = formatDateKey(now);
  if (alarm.lastTriggeredDate === todayKey) return false;

  if (alarm.days.length > 0 && !alarm.days.includes(now.getDay())) {
    return false;
  }

  return now.getHours() === parsed.hours && now.getMinutes() === parsed.minutes;
}

/**
 * Computes a human-readable label for when an alarm will next trigger.
 */
export function formatNextAlarmTime(alarm: AlarmItem, now: Date = new Date()): string {
  if (!alarm.enabled) return 'Off';

  if (alarm.snoozedUntil) {
    const snoozeMs = new Date(alarm.snoozedUntil).getTime();
    if (!Number.isNaN(snoozeMs)) {
      const minsLeft = Math.max(0, Math.ceil((snoozeMs - now.getTime()) / 60_000));
      return minsLeft === 0 ? 'Snooze ending now' : `Snoozed • ${minsLeft}m left`;
    }
  }

  const parsed = parseHHMM(alarm.time);
  if (!parsed) return 'Invalid time';

  const todayKey = formatDateKey(now);
  const candidate = new Date(now);
  candidate.setSeconds(0, 0);

  for (let offset = 0; offset < 8; offset += 1) {
    const d = new Date(candidate);
    d.setDate(candidate.getDate() + offset);
    d.setHours(parsed.hours, parsed.minutes, 0, 0);

    if (offset === 0 && (d.getTime() < now.getTime() || alarm.lastTriggeredDate === todayKey)) {
      continue;
    }
    if (alarm.days.length > 0 && !alarm.days.includes(d.getDay())) {
      continue;
    }

    if (offset === 0) return `Today at ${alarm.time}`;
    if (offset === 1) return `Tomorrow at ${alarm.time}`;
    const dayName = d.toLocaleDateString([], { weekday: 'short' });
    return `${dayName} at ${alarm.time}`;
  }

  return alarm.time;
}

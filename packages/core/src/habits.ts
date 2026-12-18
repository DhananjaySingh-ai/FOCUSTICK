import type { HabitItem, RecurrenceRule } from './types.js';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextDueDate(currentIso: string | null, rule: RecurrenceRule): string | null {
  if (rule === 'none') return null;
  const base = currentIso ? new Date(currentIso) : new Date();
  const next = new Date(base);

  if (rule === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (rule === 'weekdays') {
    do {
      next.setDate(next.getDate() + 1);
    } while (next.getDay() === 0 || next.getDay() === 6);
  } else if (rule === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (rule === 'monthly') {
    const origDay = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    const daysInTargetMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(origDay, daysInTargetMonth));
  }
  return next.toISOString();
}

export function isHabitScheduledForDate(habit: HabitItem, date: Date): boolean {
  if (habit.frequency === 'daily') return true;
  if (habit.frequency === 'custom') return habit.targetDays.includes(date.getDay());
  // weekly: eligible any day unless targetDays specifies preferred days
  return habit.targetDays.length === 0 || habit.targetDays.includes(date.getDay());
}

export function calculateHabitStats(
  habit: HabitItem,
  today: Date = new Date()
): { currentStreak: number; longestStreak: number; totalCompletions: number; completionRate30d: number } {
  const targetPerDay = Math.max(1, Number.isFinite(habit.targetPerDay) ? Math.floor(habit.targetPerDay) : 1);
  const todayKey = formatDateKey(today);
  let totalCompletions = 0;
  for (const count of Object.values(habit.logs)) {
    if (count >= targetPerDay) totalCompletions += 1;
  }

  // Walk backwards up to 365 days for current streak
  let currentStreak = 0;
  const cursor = new Date(today);
  for (let i = 0; i < 365; i += 1) {
    const key = formatDateKey(cursor);
    const done = (habit.logs[key] ?? 0) >= targetPerDay;
    if (!isHabitScheduledForDate(habit, cursor)) {
      cursor.setDate(cursor.getDate() - 1);
      continue;
    }
    if (done) {
      currentStreak += 1;
    } else if (key === todayKey && i === 0) {
      // Allow today to remain incomplete without breaking yesterday's active streak
    } else {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak across logged dates sorted chronologically
  const sortedDates = Object.keys(habit.logs).sort();
  let longestStreak = currentStreak;
  let running = 0;
  let prevTime: number | null = null;
  for (const key of sortedDates) {
    if ((habit.logs[key] ?? 0) < targetPerDay) continue;
    const t = new Date(`${key}T00:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86_400_000) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevTime = t;
  }

  // 30-day completion rate on scheduled days
  let scheduledDays30 = 0;
  let completedDays30 = 0;
  const rateCursor = new Date(today);
  for (let i = 0; i < 30; i += 1) {
    if (isHabitScheduledForDate(habit, rateCursor)) {
      scheduledDays30 += 1;
      const key = formatDateKey(rateCursor);
      if ((habit.logs[key] ?? 0) >= targetPerDay) completedDays30 += 1;
    }
    rateCursor.setDate(rateCursor.getDate() - 1);
  }

  const completionRate30d =
    scheduledDays30 === 0 ? 0 : Math.round((completedDays30 / scheduledDays30) * 100);

  return { currentStreak, longestStreak, totalCompletions, completionRate30d };
}

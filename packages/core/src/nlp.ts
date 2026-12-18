import type { Priority, RecurrenceRule } from './types.js';

export interface ParsedTaskInput {
  title: string;
  dueAt: string | null;
  durationMinutes: number;
  priority: Priority;
  tags: string[];
  recurrence: RecurrenceRule;
  constantReminder: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function setTimeOnDate(base: Date, hours: number, minutes: number): Date {
  const result = new Date(base);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

function nextWeekdayDate(now: Date, targetDay: number): Date {
  const d = new Date(now);
  const diff = (targetDay - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d;
}

/**
 * Parses TickTick-style natural-language task strings such as:
 * "Finish math homework tomorrow at 6:30pm #school !high every weekday 45m"
 */
export function parseNaturalTaskInput(rawInput: string, now: Date = new Date()): ParsedTaskInput {
  let working = rawInput.trim();
  const tags: string[] = [];
  let priority: Priority = 0;
  let recurrence: RecurrenceRule = 'none';
  let durationMinutes = 30;
  let constantReminder = false;

  // Extract #tags
  working = working.replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_m, lead, tag) => {
    const clean = String(tag).toLowerCase();
    if (!tags.includes(clean)) tags.push(clean);
    return lead;
  });

  // Extract !priority or !!! / !! / !
  const priorityToken = working.match(/(?:^|\s)(!high|!urgent|!medium|!med|!low|!!!|!!|!)(?=\s|$)/i);
  if (priorityToken) {
    const token = priorityToken[1].toLowerCase();
    if (token === '!high' || token === '!urgent' || token === '!!!') priority = 3;
    else if (token === '!medium' || token === '!med' || token === '!!') priority = 2;
    else priority = 1;
    working = working.replace(priorityToken[0], ' ');
  }

  // Extract constant reminder flag
  if (/(?:^|\s)(?:\*constant|!alarm)(?=\s|$)/i.test(working)) {
    constantReminder = true;
    working = working.replace(/(?:^|\s)(?:\*constant|!alarm)(?=\s|$)/gi, ' ');
  }

  // Extract duration like 45m, 1h, 1.5h, 90min
  const durMatch = working.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins)\b/i);
  if (durMatch) {
    const value = Number.parseFloat(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    durationMinutes = unit.startsWith('h') ? Math.round(value * 60) : Math.round(value);
    working = working.replace(durMatch[0], ' ');
  }

  // Extract recurrence
  const recPatterns: Array<[RegExp, RecurrenceRule]> = [
    [/(?:^|\s)(?:every\s+day|daily)(?=\s|$)/i, 'daily'],
    [/(?:^|\s)(?:every\s+weekday|weekdays)(?=\s|$)/i, 'weekdays'],
    [/(?:^|\s)(?:every\s+week|weekly)(?=\s|$)/i, 'weekly'],
    [/(?:^|\s)(?:every\s+month|monthly)(?=\s|$)/i, 'monthly'],
  ];
  for (const [pattern, rule] of recPatterns) {
    if (pattern.test(working)) {
      recurrence = rule;
      working = working.replace(pattern, ' ');
      break;
    }
  }

  // Extract date
  let resolvedDate: Date | null = null;
  const isoMatch = working.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
  if (isoMatch) {
    const [y, m, d] = isoMatch[1].split('-').map(Number);
    const candidate = new Date(y, m - 1, d, 9, 0, 0, 0);
    if (
      candidate.getFullYear() === y &&
      candidate.getMonth() === m - 1 &&
      candidate.getDate() === d
    ) {
      resolvedDate = candidate;
      working = working.replace(isoMatch[0], ' ');
    }
  } else if (/(?:^|\s)today(?=\s|$)/i.test(working)) {
    resolvedDate = setTimeOnDate(now, 9, 0);
    working = working.replace(/(?:^|\s)today(?=\s|$)/gi, ' ');
  } else if (/(?:^|\s)(?:tomorrow|tmr)(?=\s|$)/i.test(working)) {
    const tmr = new Date(now);
    tmr.setDate(tmr.getDate() + 1);
    resolvedDate = setTimeOnDate(tmr, 9, 0);
    working = working.replace(/(?:^|\s)(?:tomorrow|tmr)(?=\s|$)/gi, ' ');
  } else {
    const dayMatch = working.match(
      /(?:^|\s)(?:next\s+)?(sunday|sun|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat)(?=\s|$)/i
    );
    if (dayMatch) {
      const target = WEEKDAY_MAP[dayMatch[1].toLowerCase()];
      resolvedDate = setTimeOnDate(nextWeekdayDate(now, target), 9, 0);
      working = working.replace(dayMatch[0], ' ');
    }
  }

  // Extract time like "at 6:30pm", "at 14:00", "6pm"
  const timeMatch = working.match(/(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s|$)/i);
  if (timeMatch && (timeMatch[3] || timeMatch[2] || /\bat\s+/i.test(timeMatch[0]))) {
    let hours = Number.parseInt(timeMatch[1], 10);
    const mins = timeMatch[2] ? Number.parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3]?.toLowerCase();
    const valid12h = !meridiem || (hours >= 1 && hours <= 12);
    if (valid12h) {
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
        const base = resolvedDate ?? new Date(now);
        resolvedDate = setTimeOnDate(base, hours, mins);
        working = working.replace(timeMatch[0], ' ');
      }
    }
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim();

  return {
    title: cleanTitle || rawInput.trim(),
    dueAt: resolvedDate ? resolvedDate.toISOString() : null,
    durationMinutes: Math.max(5, Math.min(1440, Number.isFinite(durationMinutes) ? durationMinutes : 30)),
    priority,
    tags,
    recurrence,
    constantReminder,
  };
}

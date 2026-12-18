import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Clock } from 'lucide-react';
import { formatDateKey, type TaskItem } from '@focustick/core';

interface CalendarViewProps {
  tasks: TaskItem[];
  onScheduleTask: (taskId: string, dueIso: string) => Promise<void>;
  onToggleTask: (taskId: string) => Promise<void>;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 - 23:00
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({ tasks, onScheduleTask, onToggleTask }: CalendarViewProps) {
  const [mode, setMode] = useState<'day' | 'week' | 'month'>('day');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [selectedTaskToBlock, setSelectedTaskToBlock] = useState<string>('');

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.completedAt && !t.dueAt),
    [tasks]
  );

  const todayKey = formatDateKey(new Date());
  const selectedDateKey = formatDateKey(selectedDate);

  const dayTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (!t.dueAt) return false;
      const d = new Date(t.dueAt);
      return !Number.isNaN(d.getTime()) && formatDateKey(d) === selectedDateKey;
    });
  }, [tasks, selectedDateKey]);

  const weekDays = useMemo(() => {
    const start = new Date(selectedDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [selectedDate]);

  const monthDays = useMemo(() => {
    const first = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    const daysInMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate();
    const startOffset = first.getDay();
    const cellCount = startOffset + daysInMonth > 35 ? 42 : 35;
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);
    return Array.from({ length: cellCount }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [selectedDate]);

  async function assignHourSlot(hour: number) {
    if (!selectedTaskToBlock) return;
    const d = new Date(selectedDate);
    d.setHours(hour, 0, 0, 0);
    await onScheduleTask(selectedTaskToBlock, d.toISOString());
    setSelectedTaskToBlock('');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '12px 16px',
        }}
      >
        <div className="segmented" role="tablist">
          <button
            type="button"
            className={`segmented-btn ${mode === 'day' ? 'active' : ''}`}
            onClick={() => setMode('day')}
          >
            Day (Time Block)
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'week' ? 'active' : ''}`}
            onClick={() => setMode('week')}
          >
            Week
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'month' ? 'active' : ''}`}
            onClick={() => setMode('month')}
          >
            Month
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="date"
            className="input"
            style={{ padding: '6px 10px', fontSize: '0.82rem' }}
            value={selectedDateKey}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(new Date(`${e.target.value}T12:00:00`));
            }}
          />
          <button type="button" className="btn btn-sm" onClick={() => setSelectedDate(new Date())}>
            Today
          </button>
        </div>
      </div>

      {mode === 'day' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16, alignItems: 'start' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarIcon size={15} color="#818cf8" />
                {selectedDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
              </span>
              {selectedTaskToBlock && (
                <span className="chip medium">Select an hour slot to place task</span>
              )}
            </div>

            {HOURS.map((hour) => {
              const slotTasks = dayTasks.filter((t) => new Date(t.dueAt!).getHours() === hour);
              return (
                <div
                  key={hour}
                  onClick={() => void assignHourSlot(hour)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '64px 1fr',
                    gap: 12,
                    padding: '7px 10px',
                    borderRadius: 9,
                    border: selectedTaskToBlock ? '1px dashed rgba(99,102,241,0.5)' : '1px solid var(--border)',
                    background: selectedTaskToBlock ? 'rgba(99,102,241,0.06)' : 'var(--bg-input)',
                    cursor: selectedTaskToBlock ? 'pointer' : 'default',
                    minHeight: 44,
                    alignItems: 'center',
                    transition: 'background 0.14s ease, border-color 0.14s ease',
                  }}
                >
                  <span
                    style={{
                      color: 'var(--muted)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {String(hour).padStart(2, '0')}:00
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {slotTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`btn btn-sm ${t.completedAt ? 'btn-success' : 'btn-primary'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleTask(t.id);
                        }}
                      >
                        {t.title}
                        <span style={{ opacity: 0.8, fontVariantNumeric: 'tabular-nums' }}>
                          {t.durationMinutes}m
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, position: 'sticky', top: 0 }}>
            <div>
              <span className="section-heading">Unscheduled</span>
              <p className="muted-text" style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>
                Click a task, then click an hour row to time-block it.
              </p>
            </div>
            {unscheduledTasks.length === 0 ? (
              <div className="empty-state" style={{ padding: '22px 14px' }}>
                <Clock size={18} color="#64748b" />
                <span style={{ fontSize: '0.8rem' }}>All active tasks are scheduled.</span>
              </div>
            ) : (
              unscheduledTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn ${selectedTaskToBlock === t.id ? 'btn-primary' : ''}`}
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() => setSelectedTaskToBlock(t.id === selectedTaskToBlock ? '' : t.id)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.title}
                  </span>
                  <span className="badge" style={{ flexShrink: 0 }}>{t.durationMinutes}m</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {mode === 'week' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 10 }}>
          {weekDays.map((day) => {
            const key = formatDateKey(day);
            const isToday = key === todayKey;
            const list = tasks.filter((t) => {
              if (!t.dueAt) return false;
              const d = new Date(t.dueAt);
              return !Number.isNaN(d.getTime()) && formatDateKey(d) === key;
            });
            return (
              <div
                key={key}
                className="card"
                style={{
                  minHeight: 290,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: 12,
                  borderColor: isToday ? 'rgba(99,102,241,0.55)' : undefined,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: 8,
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase' }}>
                    {day.toLocaleDateString([], { weekday: 'short' })}
                  </span>
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      width: 24,
                      height: 24,
                      borderRadius: 99,
                      display: 'grid',
                      placeItems: 'center',
                      background: isToday ? 'var(--accent)' : 'transparent',
                      color: isToday ? '#fff' : 'var(--text)',
                    }}
                  >
                    {day.getDate()}
                  </span>
                </div>
                {list.map((t) => (
                  <div
                    key={t.id}
                    className={`chip ${t.priority === 3 ? 'urgent' : t.priority === 2 ? 'medium' : ''}`}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 8,
                      whiteSpace: 'normal',
                      lineHeight: 1.3,
                      textDecoration: t.completedAt ? 'line-through' : 'none',
                    }}
                  >
                    {t.title}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {mode === 'month' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-heading" style={{ padding: '0 4px', fontSize: '1.05rem' }}>
            {selectedDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, padding: '0 4px' }}>
            {WEEKDAY_LABELS.map((label) => (
              <div
                key={label}
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--muted)',
                  textAlign: 'center',
                }}
              >
                {label}
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8 }}>
            {monthDays.map((day) => {
              const key = formatDateKey(day);
              const count = tasks.filter((t) => {
                if (!t.dueAt) return false;
                const d = new Date(t.dueAt);
                return !Number.isNaN(d.getTime()) && formatDateKey(d) === key;
              }).length;
              const isCurrentMonth = day.getMonth() === selectedDate.getMonth();
              const isToday = key === todayKey;
              return (
                <button
                  key={key}
                  type="button"
                  className="card card-interactive"
                  onClick={() => {
                    setSelectedDate(day);
                    setMode('day');
                  }}
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    minHeight: 88,
                    padding: 12,
                    opacity: isCurrentMonth ? 1 : 0.4,
                    borderColor: isToday
                      ? 'var(--accent)'
                      : key === selectedDateKey
                      ? 'rgba(99,102,241,0.5)'
                      : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      color: isToday ? '#a5b4fc' : 'var(--text)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {day.getDate()}
                  </div>
                  {count > 0 && <span className="chip accent" style={{ width: 'fit-content' }}>{count} task{count > 1 ? 's' : ''}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

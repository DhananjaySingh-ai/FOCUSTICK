import { useMemo, useState } from 'react';
import { formatDateKey, type TaskItem } from '@focustick/core';

interface CalendarViewProps {
  tasks: TaskItem[];
  onScheduleTask: (taskId: string, dueIso: string) => Promise<void>;
  onToggleTask: (taskId: string) => Promise<void>;
}

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 - 21:00

export function CalendarView({ tasks, onScheduleTask, onToggleTask }: CalendarViewProps) {
  const [mode, setMode] = useState<'day' | 'week' | 'month'>('day');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [selectedTaskToBlock, setSelectedTaskToBlock] = useState<string>('');

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.completedAt && !t.dueAt),
    [tasks]
  );

  const selectedDateKey = formatDateKey(selectedDate);

  const dayTasks = useMemo(() => {
    return tasks.filter((t) => t.dueAt && formatDateKey(new Date(t.dueAt)) === selectedDateKey);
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
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className={`btn ${mode === 'day' ? 'btn-primary' : ''}`}
            onClick={() => setMode('day')}
          >
            Day (Time Block)
          </button>
          <button
            type="button"
            className={`btn ${mode === 'week' ? 'btn-primary' : ''}`}
            onClick={() => setMode('week')}
          >
            Week
          </button>
          <button
            type="button"
            className={`btn ${mode === 'month' ? 'btn-primary' : ''}`}
            onClick={() => setMode('month')}
          >
            Month
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="date"
            className="input"
            value={selectedDateKey}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(new Date(`${e.target.value}T12:00:00`));
            }}
          />
          <button type="button" className="btn" onClick={() => setSelectedDate(new Date())}>
            Today
          </button>
        </div>
      </div>

      {mode === 'day' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 290px', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ marginBottom: 6 }}>
              Time Blocks — {selectedDate.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
            </strong>
            {selectedTaskToBlock && (
              <div className="chip medium">Click any hour row below to time-block the selected task!</div>
            )}
            {HOURS.map((hour) => {
              const slotTasks = dayTasks.filter((t) => new Date(t.dueAt!).getHours() === hour);
              return (
                <div
                  key={hour}
                  onClick={() => void assignHourSlot(hour)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '72px 1fr',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: selectedTaskToBlock ? 'rgba(99,102,241,0.08)' : 'var(--bg)',
                    cursor: selectedTaskToBlock ? 'pointer' : 'default',
                    minHeight: 44,
                    alignItems: 'center',
                  }}
                >
                  <span style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>
                    {String(hour).padStart(2, '0')}:00
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {slotTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`btn ${t.completedAt ? 'btn-success' : 'btn-primary'}`}
                        style={{ padding: '4px 10px', fontSize: '0.82rem' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleTask(t.id);
                        }}
                      >
                        {t.title} ({t.durationMinutes}m)
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card" style={{ height: 'fit-content', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong>Unscheduled Tasks</strong>
            <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              Select a task, then click an hour slot to time-block it.
            </span>
            {unscheduledTasks.length === 0 ? (
              <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>All active tasks are scheduled.</span>
            ) : (
              unscheduledTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`btn ${selectedTaskToBlock === t.id ? 'btn-primary' : ''}`}
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => setSelectedTaskToBlock(t.id === selectedTaskToBlock ? '' : t.id)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.title}
                  </span>
                  <span className="badge">{t.durationMinutes}m</span>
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
            const list = tasks.filter((t) => t.dueAt && formatDateKey(new Date(t.dueAt)) === key);
            return (
              <div key={key} className="card" style={{ minHeight: 280, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong>{day.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</strong>
                {list.map((t) => (
                  <div
                    key={t.id}
                    className="chip"
                    style={{
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: 8,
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8 }}>
          {monthDays.map((day) => {
            const key = formatDateKey(day);
            const count = tasks.filter((t) => t.dueAt && formatDateKey(new Date(t.dueAt)) === key).length;
            const isCurrentMonth = day.getMonth() === selectedDate.getMonth();
            return (
              <button
                key={key}
                type="button"
                className="card"
                onClick={() => {
                  setSelectedDate(day);
                  setMode('day');
                }}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  minHeight: 82,
                  opacity: isCurrentMonth ? 1 : 0.45,
                  borderColor: key === selectedDateKey ? 'var(--accent)' : undefined,
                }}
              >
                <div style={{ fontWeight: 600 }}>{day.getDate()}</div>
                {count > 0 && <div className="chip" style={{ marginTop: 6 }}>{count} task(s)</div>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

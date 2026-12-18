import { useMemo, useState } from 'react';
import { Check, Flame, Plus, Trash2, TrendingUp } from 'lucide-react';
import { calculateHabitStats, formatDateKey, type HabitItem } from '@focustick/core';

interface HabitsViewProps {
  habits: HabitItem[];
  onCreateHabit: (input: { name: string; targetPerDay: number; reminderTime: string | null }) => Promise<void>;
  onCheckIn: (id: string, dateKey: string, delta: number) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
}

export function HabitsView({ habits, onCreateHabit, onCheckIn, onDeleteHabit }: HabitsViewProps) {
  const [name, setName] = useState('');
  const [targetPerDay, setTargetPerDay] = useState(1);
  const [reminderTime, setReminderTime] = useState('09:00');

  const today = new Date();
  const todayKey = formatDateKey(today);

  const last14Days = useMemo(() => {
    return Array.from({ length: 14 }, (_, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (13 - idx));
      return {
        key: formatDateKey(d),
        label: d.getDate(),
        weekday: d.toLocaleDateString([], { weekday: 'narrow' }),
        isToday: formatDateKey(d) === todayKey,
      };
    });
  }, [todayKey]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateHabit({
      name: name.trim(),
      targetPerDay,
      reminderTime: reminderTime || null,
    });
    setName('');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={handleAdd} className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="New habit (e.g. Meditate 15 min, Drink 8 glasses of water)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="number"
            className="input"
            style={{ width: 72 }}
            min={1}
            max={20}
            value={targetPerDay}
            onChange={(e) => setTargetPerDay(Number(e.target.value) || 1)}
            title="Target per day"
            aria-label="Target per day"
          />
          <span className="muted-text" style={{ fontSize: '0.78rem' }}>/ day</span>
        </div>
        <input
          type="time"
          className="input"
          value={reminderTime}
          onChange={(e) => setReminderTime(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          <Plus size={16} /> Add Habit
        </button>
      </form>

      {habits.length === 0 ? (
        <div className="empty-state">
          <Flame size={26} color="#64748b" />
          <strong style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>No habits yet</strong>
          <span style={{ fontSize: '0.82rem' }}>Add a daily habit above to start tracking streaks and heatmaps.</span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {habits.map((habit) => {
            const stats = calculateHabitStats(habit, today);
            const todayCount = habit.logs[todayKey] ?? 0;
            const todayDone = todayCount >= habit.targetPerDay;

            return (
              <div key={habit.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 99,
                          background: habit.color,
                          boxShadow: `0 0 10px ${habit.color}88`,
                        }}
                      />
                      <strong style={{ fontSize: '1rem', letterSpacing: '-0.01em' }}>{habit.name}</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span className="chip medium">
                        <Flame size={12} /> {stats.currentStreak}d streak • Best {stats.longestStreak}d
                      </span>
                      <span className="chip success">
                        <TrendingUp size={12} /> {stats.completionRate30d}% (30d)
                      </span>
                      <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        Today: {todayCount}/{habit.targetPerDay}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={`btn ${todayDone ? 'btn-success' : 'btn-primary'}`}
                      onClick={() => void onCheckIn(habit.id, todayKey, todayDone ? -1 : 1)}
                    >
                      {todayDone && <Check size={15} />}
                      {todayDone ? 'Done Today' : '+1 Check-in'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-icon"
                      aria-label="Delete habit"
                      onClick={() => void onDeleteHabit(habit.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(14, minmax(0, 1fr))', gap: 6 }}>
                  {last14Days.map((day) => {
                    const count = habit.logs[day.key] ?? 0;
                    const met = count >= habit.targetPerDay;
                    return (
                      <button
                        key={day.key}
                        type="button"
                        title={`${day.key}: ${count}/${habit.targetPerDay}`}
                        onClick={() => void onCheckIn(habit.id, day.key, met ? -1 : 1)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                          height: 44,
                          borderRadius: 8,
                          border: day.isToday
                            ? '1px solid var(--accent)'
                            : met
                            ? '1px solid rgba(16,185,129,0.5)'
                            : '1px solid var(--border)',
                          cursor: 'pointer',
                          background: met
                            ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)'
                            : count > 0
                            ? 'rgba(16,185,129,0.22)'
                            : 'var(--bg-input)',
                          color: met ? '#022c22' : 'var(--muted)',
                          fontWeight: 600,
                          fontSize: '0.72rem',
                          fontVariantNumeric: 'tabular-nums',
                          transition: 'transform 0.1s ease, border-color 0.14s ease',
                        }}
                      >
                        <span style={{ fontSize: '0.62rem', opacity: met ? 0.75 : 0.6 }}>{day.weekday}</span>
                        <span>{day.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

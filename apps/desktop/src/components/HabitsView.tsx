import { useMemo, useState } from 'react';
import { Flame, Plus, Trash2 } from 'lucide-react';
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
      return { key: formatDateKey(d), label: d.getDate() };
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
      <form onSubmit={handleAdd} className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="New habit (e.g. Meditate 15 min, Drink 8 glasses of water)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          type="number"
          className="input"
          style={{ width: 110 }}
          min={1}
          max={20}
          value={targetPerDay}
          onChange={(e) => setTargetPerDay(Number(e.target.value) || 1)}
          title="Target per day"
        />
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {habits.map((habit) => {
          const stats = calculateHabitStats(habit, today);
          const todayCount = habit.logs[todayKey] ?? 0;
          const todayDone = todayCount >= habit.targetPerDay;

          return (
            <div key={habit.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: '1.05rem' }}>{habit.name}</strong>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <span className="chip medium">
                      <Flame size={12} /> Streak: {stats.currentStreak}d (Best {stats.longestStreak}d)
                    </span>
                    <span className="chip">30-Day Rate: {stats.completionRate30d}%</span>
                    <span className="chip">Today: {todayCount}/{habit.targetPerDay}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`btn ${todayDone ? 'btn-success' : 'btn-primary'}`}
                    onClick={() => void onCheckIn(habit.id, todayKey, todayDone ? -1 : 1)}
                  >
                    {todayDone ? 'Completed Today' : '+1 Check-in'}
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => void onDeleteHabit(habit.id)}>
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
                        height: 30,
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                        background: met ? 'var(--success)' : count > 0 ? 'rgba(16,185,129,0.35)' : 'var(--bg)',
                        color: met ? '#042f2e' : 'var(--muted)',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                      }}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

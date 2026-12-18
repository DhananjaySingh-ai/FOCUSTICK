import { useMemo } from 'react';
import { Activity, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { formatDateKey, type PomodoroSession, type TaskItem, type UsageEntry } from '@focustick/core';

interface AnalyticsViewProps {
  usageEntries: UsageEntry[];
  tasks: TaskItem[];
  pomodoroSessions: PomodoroSession[];
}

export function AnalyticsView({ usageEntries, tasks, pomodoroSessions }: AnalyticsViewProps) {
  const todayKey = formatDateKey(new Date());

  const stats = useMemo(() => {
    const todayEntries = usageEntries.filter((u) => u.date === todayKey);
    const totalSeconds = todayEntries.reduce((s, u) => s + u.activeSeconds, 0);
    const blockedAttempts = todayEntries.reduce((s, u) => s + u.blockedAttempts, 0);
    const completedTasksToday = tasks.filter(
      (t) => t.completedAt && formatDateKey(new Date(t.completedAt)) === todayKey
    ).length;
    const focusMinutesToday = pomodoroSessions
      .filter((p) => p.completed && formatDateKey(new Date(p.startedAt)) === todayKey)
      .reduce((s, p) => s + p.workMinutes, 0);

    const topTargets = [...todayEntries]
      .sort((a, b) => b.activeSeconds - a.activeSeconds)
      .slice(0, 12);

    return {
      totalMinutes: Math.round(totalSeconds / 60),
      blockedAttempts,
      completedTasksToday,
      focusMinutesToday,
      topTargets,
    };
  }, [usageEntries, tasks, pomodoroSessions, todayKey]);

  const maxSeconds = Math.max(60, ...stats.topTargets.map((t) => t.activeSeconds));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-3">
        <div className="card kpi-card" style={{ ['--kpi-accent' as string]: 'var(--accent)' }}>
          <div className="kpi-label">
            <span>Tracked Screen Time</span>
            <Clock size={15} color="#818cf8" />
          </div>
          <div className="kpi-value">{stats.totalMinutes} <span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--muted)' }}>min</span></div>
          <span className="muted-text">Active foreground time today</span>
        </div>

        <div className="card kpi-card" style={{ ['--kpi-accent' as string]: 'var(--warning)' }}>
          <div className="kpi-label">
            <span>Distractions Blocked</span>
            <ShieldAlert size={15} color="#f59e0b" />
          </div>
          <div className="kpi-value" style={{ color: '#fcd34d' }}>{stats.blockedAttempts}</div>
          <span className="muted-text">Sites, Shorts &amp; apps intercepted</span>
        </div>

        <div className="card kpi-card" style={{ ['--kpi-accent' as string]: 'var(--success)' }}>
          <div className="kpi-label">
            <span>Deep Work Output</span>
            <CheckCircle2 size={15} color="#10b981" />
          </div>
          <div className="kpi-value" style={{ color: '#6ee7b7' }}>
            {stats.focusMinutesToday}<span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--muted)' }}>m</span>
          </div>
          <span className="muted-text">{stats.completedTasksToday} task(s) completed today</span>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={16} color="#818cf8" />
            <span className="section-heading">App &amp; Website Breakdown (Today)</span>
          </div>
          <div style={{ display: 'flex', gap: 10, fontSize: '0.74rem', color: 'var(--muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--success)' }} /> Productive
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--accent)' }} /> Neutral
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--danger)' }} /> Distracting
            </span>
          </div>
        </div>

        {stats.topTargets.length === 0 ? (
          <div className="empty-state">
            <Activity size={24} color="#64748b" />
            <strong style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>No activity recorded yet today</strong>
            <span style={{ fontSize: '0.82rem', maxWidth: 420 }}>
              Usage populates automatically as you work on Windows and browse with the FocusTick extension connected.
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {stats.topTargets.map((entry) => {
              const pct = Math.max(4, Math.round((entry.activeSeconds / maxSeconds) * 100));
              const barColor =
                entry.category === 'distracting'
                  ? 'linear-gradient(90deg, #f43f5e, #fb7185)'
                  : entry.category === 'productive'
                  ? 'linear-gradient(90deg, #10b981, #34d399)'
                  : 'linear-gradient(90deg, #6366f1, #818cf8)';
              return (
                <div key={entry.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: '0.85rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                      {entry.displayName}
                      <span className="chip">{entry.platform}</span>
                    </span>
                    <span style={{ color: 'var(--muted)', fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }}>
                      {Math.round(entry.activeSeconds / 60)}m • {entry.launches} opens
                      {entry.blockedAttempts > 0 ? ` • ${entry.blockedAttempts} blocked` : ''}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

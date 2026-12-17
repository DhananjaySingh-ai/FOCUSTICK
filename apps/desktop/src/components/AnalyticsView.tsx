import { useMemo } from 'react';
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
      .slice(0, 10);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid-3">
        <div className="card">
          <div style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>Today&apos;s Tracked Screen Time</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: 6 }}>{stats.totalMinutes} min</div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>Distractions Blocked Today</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: 6, color: 'var(--warning)' }}>
            {stats.blockedAttempts}
          </div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>Tasks &amp; Focus Today</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: 6, color: 'var(--success)' }}>
            {stats.completedTasksToday} tasks • {stats.focusMinutesToday}m
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <strong>App &amp; Website Screen Time Breakdown (Today)</strong>
        {stats.topTargets.length === 0 ? (
          <div style={{ color: 'var(--muted)' }}>
            Usage data populates automatically as you use Windows apps and browse with the FocusTick extension.
          </div>
        ) : (
          stats.topTargets.map((entry) => {
            const pct = Math.max(4, Math.round((entry.activeSeconds / maxSeconds) * 100));
            return (
              <div key={entry.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                  <span>
                    {entry.displayName} <span className="chip">{entry.platform}</span>
                  </span>
                  <span style={{ color: 'var(--muted)' }}>
                    {Math.round(entry.activeSeconds / 60)}m • {entry.launches} opens • {entry.blockedAttempts} blocked
                  </span>
                </div>
                <div style={{ height: 8, background: 'var(--bg)', borderRadius: 999, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: entry.category === 'distracting' ? 'var(--danger)' : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

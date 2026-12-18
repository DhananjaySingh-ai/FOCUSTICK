import { CloudRain, Coffee, Play, Square, Trees, Volume2, VolumeX, Waves } from 'lucide-react';
import type { NoisePreset, PomodoroSession, TaskItem } from '@focustick/core';

interface FocusViewProps {
  tasks: TaskItem[];
  sessions: PomodoroSession[];
  activeSession: PomodoroSession | null;
  secondsLeft: number;
  selectedTaskId: string;
  workMinutes: number;
  breakMinutes: number;
  noisePreset: NoisePreset;
  noiseVolume: number;
  onSelectTaskId: (id: string) => void;
  onChangeWorkMinutes: (m: number) => void;
  onChangeBreakMinutes: (m: number) => void;
  onChangeNoisePreset: (p: NoisePreset) => void;
  onChangeNoiseVolume: (v: number) => void;
  onStart: () => Promise<void>;
  onStop: (completed: boolean) => Promise<void>;
}

const SOUND_OPTIONS: Array<{ id: NoisePreset; label: string; icon: typeof CloudRain }> = [
  { id: 'none', label: 'Off', icon: VolumeX },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'brown', label: 'Brown', icon: Waves },
  { id: 'forest', label: 'Forest', icon: Trees },
  { id: 'cafe', label: 'Cafe', icon: Coffee },
];

export function FocusView({
  tasks,
  sessions,
  activeSession,
  secondsLeft,
  selectedTaskId,
  workMinutes,
  breakMinutes,
  noisePreset,
  noiseVolume,
  onSelectTaskId,
  onChangeWorkMinutes,
  onChangeBreakMinutes,
  onChangeNoisePreset,
  onChangeNoiseVolume,
  onStart,
  onStop,
}: FocusViewProps) {
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const totalSeconds = Math.max(60, (activeSession ? activeSession.workMinutes : workMinutes) * 60);
  const progress = activeSession ? Math.min(1, Math.max(0, 1 - secondsLeft / totalSeconds)) : 0;

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const completedCount = sessions.filter((s) => s.completed).length;
  const totalFocusMinutes = sessions
    .filter((s) => s.completed)
    .reduce((sum, s) => sum + s.workMinutes, 0);

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <div
        className="card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
          padding: '30px 26px',
        }}
      >
        <span className={`chip ${activeSession ? 'accent' : ''}`}>
          {activeSession ? 'Deep Work Active — Distraction Guard On' : 'Ready for Deep Work'}
        </span>

        {/* Circular SVG countdown ring */}
        <div style={{ position: 'relative', width: 236, height: 236, display: 'grid', placeItems: 'center' }}>
          <svg width="236" height="236" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx="118"
              cy="118"
              r={radius}
              fill="none"
              stroke="var(--border)"
              strokeWidth="10"
            />
            <circle
              cx="118"
              cy="118"
              r={radius}
              fill="none"
              stroke={activeSession ? 'url(#focusGrad)' : '#4f46e5'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 0.8s linear' }}
            />
            <defs>
              <linearGradient id="focusGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            <div
              style={{
                fontSize: '3.2rem',
                fontWeight: 700,
                letterSpacing: '-0.04em',
                fontVariantNumeric: 'tabular-nums',
                color: '#f8fafc',
              }}
            >
              {mins}:{secs}
            </div>
            <span className="muted-text" style={{ fontSize: '0.76rem' }}>
              {activeSession ? `${activeSession.workMinutes} min session` : `${workMinutes}m focus / ${breakMinutes}m break`}
            </span>
          </div>
        </div>

        <label className="field-label" style={{ width: '100%' }}>
          Linked Task
          <select
            className="input"
            disabled={Boolean(activeSession)}
            value={selectedTaskId}
            onChange={(e) => onSelectTaskId(e.target.value)}
          >
            <option value="">General Focus Session (no linked task)</option>
            {tasks
              .filter((t) => !t.completedAt)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
          </select>
        </label>

        <div className="grid-2" style={{ width: '100%', gap: 10 }}>
          <label className="field-label">
            Focus Minutes
            <input
              type="number"
              className="input"
              min={1}
              max={120}
              disabled={Boolean(activeSession)}
              value={workMinutes}
              onChange={(e) => onChangeWorkMinutes(Number(e.target.value) || 25)}
            />
          </label>
          <label className="field-label">
            Break Minutes
            <input
              type="number"
              className="input"
              min={1}
              max={45}
              disabled={Boolean(activeSession)}
              value={breakMinutes}
              onChange={(e) => onChangeBreakMinutes(Number(e.target.value) || 5)}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: 10, width: '100%' }}>
          {!activeSession ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1, padding: '11px 16px' }}
              onClick={() => void onStart()}
            >
              <Play size={16} /> Start Focus Session
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-success"
                style={{ flex: 1, padding: '11px 16px' }}
                onClick={() => void onStop(true)}
              >
                Complete Early
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '11px 16px' }}
                onClick={() => void onStop(false)}
              >
                <Square size={14} /> Abandon
              </button>
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Volume2 size={16} color="#818cf8" />
            <span className="section-heading">Ambient Soundscapes</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
            {SOUND_OPTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`sound-tile ${noisePreset === id ? 'active' : ''}`}
                onClick={() => onChangeNoisePreset(id)}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.8rem', color: 'var(--muted)' }}>
            <span>Volume</span>
            <input
              type="range"
              className="range-slider"
              min={0}
              max={1}
              step={0.05}
              value={noiseVolume}
              onChange={(e) => onChangeNoiseVolume(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ minWidth: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {Math.round(noiseVolume * 100)}%
            </span>
          </label>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="section-heading">Recent Sessions</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <span className="chip success">{completedCount} done</span>
              <span className="chip accent">{totalFocusMinutes}m</span>
            </div>
          </div>

          {sessions.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              <span style={{ fontSize: '0.82rem' }}>Complete your first Pomodoro session to see history here.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessions.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                      className={`status-dot ${s.completed ? 'online' : s.endedAt ? 'idle' : 'offline'}`}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.taskTitle ?? 'General Deep Work'}
                    </span>
                  </span>
                  <span className="chip" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {s.workMinutes}m • {s.completed ? 'Completed' : s.endedAt ? 'Stopped' : 'Running'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

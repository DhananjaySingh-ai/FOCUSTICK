import { Volume2 } from 'lucide-react';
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
  const completedCount = sessions.filter((s) => s.completed).length;
  const totalFocusMinutes = sessions
    .filter((s) => s.completed)
    .reduce((sum, s) => sum + s.workMinutes, 0);

  return (
    <div className="grid-2">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: 28 }}>
        <div className="chip">
          {activeSession ? 'Focus Session Active — Pomodoro Blocker Enforced' : 'Ready for Deep Work'}
        </div>
        <div style={{ fontSize: '4.2rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {mins}:{secs}
        </div>
        <select
          className="input"
          style={{ width: '100%' }}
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
        <div className="grid-2" style={{ width: '100%' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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

        <div style={{ display: 'flex', gap: 10 }}>
          {!activeSession ? (
            <button type="button" className="btn btn-primary" onClick={() => void onStart()}>
              Start Focus Session
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-success" onClick={() => void onStop(true)}>
                Complete Early
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void onStop(false)}>
                Abandon
              </button>
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Volume2 size={18} />
            <strong>Focus White Noise & Soundscapes</strong>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(['none', 'rain', 'brown', 'forest', 'cafe'] as NoisePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                className={`btn ${noisePreset === preset ? 'btn-primary' : ''}`}
                onClick={() => onChangeNoisePreset(preset)}
              >
                {preset.charAt(0).toUpperCase() + preset.slice(1)}
              </button>
            ))}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.85rem' }}>
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={noiseVolume}
              onChange={(e) => onChangeNoiseVolume(Number(e.target.value))}
              style={{ flex: 1 }}
            />
          </label>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong>Recent Focus History</strong>
          <div style={{ display: 'flex', gap: 10 }}>
            <span className="chip">{completedCount} Completed Sessions</span>
            <span className="chip">{totalFocusMinutes} Focus Minutes</span>
          </div>
          {sessions.slice(0, 5).map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
              <span>{s.taskTitle ?? 'General Deep Work'}</span>
              <span className="chip">
                {s.workMinutes}m • {s.completed ? 'Completed' : s.endedAt ? 'Stopped' : 'Running'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

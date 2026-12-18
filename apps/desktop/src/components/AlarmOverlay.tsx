import { useMemo, useState } from 'react';
import { AlarmClock, BellRing, CheckCircle2 } from 'lucide-react';
import type { AlarmChallengeType, AlarmItem, TaskItem } from '@focustick/core';

interface AlarmOverlayProps {
  mode: 'constant_reminder' | 'strict_alarm' | 'custom_alarm';
  task?: TaskItem | null;
  alarm?: AlarmItem | null;
  challengeType?: AlarmChallengeType;
  onDismiss: () => void;
  onSnooze?: () => void;
  onCompleteTask?: (taskId: string) => void;
}

export function AlarmOverlay({
  mode,
  task,
  alarm,
  challengeType = 'math',
  onDismiss,
  onSnooze,
  onCompleteTask,
}: AlarmOverlayProps) {
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  const effectiveChallenge: AlarmChallengeType =
    mode === 'custom_alarm' ? alarm?.challengeType ?? 'none' : mode === 'strict_alarm' ? challengeType : 'none';

  const puzzle = useMemo(() => {
    const a = 17 + Math.floor(Math.random() * 25);
    const b = 13 + Math.floor(Math.random() * 19);
    return {
      question: `${a} × ${b} + 14`,
      expected: String(a * b + 14),
      phrase: 'I WILL STAY FOCUSED TODAY',
    };
  }, []);

  function handleChallengeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const expected = effectiveChallenge === 'math' ? puzzle.expected : puzzle.phrase;
    if (answer.trim().toUpperCase() === expected.toUpperCase()) {
      onDismiss();
    } else {
      setError('Incorrect answer — complete the challenge to silence the alarm.');
    }
  }

  const headerTitle =
    mode === 'strict_alarm'
      ? 'Strict Morning Alarm'
      : mode === 'custom_alarm'
      ? alarm?.label || 'Focus Alarm'
      : 'Constant Task Reminder';

  const headerSubtitle =
    mode === 'custom_alarm'
      ? `${alarm?.time ?? ''} • ${effectiveChallenge === 'none' ? 'Tap dismiss or snooze' : 'Complete the challenge to silence'}`
      : mode === 'strict_alarm'
      ? 'Complete the challenge below to silence the alarm'
      : 'Persistent reminder stays visible until resolved';

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 11,
              background: 'var(--danger-soft)',
              border: '1px solid rgba(244,63,94,0.35)',
              display: 'grid',
              placeItems: 'center',
              color: '#fda4af',
              flexShrink: 0,
            }}
          >
            {mode === 'custom_alarm' ? <AlarmClock size={21} /> : <BellRing size={20} />}
          </div>
          <div>
            <div style={{ fontSize: '1.08rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
              {headerTitle}
            </div>
            <div className="muted-text">{headerSubtitle}</div>
          </div>
        </div>

        {mode === 'constant_reminder' && task && (
          <>
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-input)',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ fontSize: '1rem', fontWeight: 600 }}>{task.title}</div>
              {task.notes && <div className="muted-text">{task.notes}</div>}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={onDismiss}>
                Snooze / Dismiss
              </button>
              {onCompleteTask && (
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => {
                    onCompleteTask(task.id);
                    onDismiss();
                  }}
                >
                  <CheckCircle2 size={15} /> Mark Completed
                </button>
              )}
            </div>
          </>
        )}

        {mode === 'custom_alarm' && effectiveChallenge === 'none' && (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            {onSnooze && (
              <button type="button" className="btn" onClick={onSnooze}>
                Snooze {alarm?.snoozeMinutes ?? 5}m
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={onDismiss}>
              Dismiss Alarm
            </button>
          </div>
        )}

        {effectiveChallenge !== 'none' && (
          <form onSubmit={handleChallengeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 10,
                background: 'var(--bg-input)',
                border: '1px solid var(--border)',
                textAlign: 'center',
              }}
            >
              <div className="muted-text" style={{ marginBottom: 4 }}>
                {effectiveChallenge === 'math' ? 'Solve this expression' : 'Type this phrase exactly'}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: '0.02em', color: '#f8fafc' }}>
                {effectiveChallenge === 'math' ? puzzle.question : puzzle.phrase}
              </div>
            </div>
            <input
              className="input"
              autoFocus
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Enter answer…"
            />
            {error && <div style={{ color: '#fda4af', fontSize: '0.82rem' }}>{error}</div>}
            <div style={{ display: 'flex', gap: 10 }}>
              {mode === 'custom_alarm' && onSnooze && (
                <button type="button" className="btn" onClick={onSnooze}>
                  Snooze {alarm?.snoozeMinutes ?? 5}m
                </button>
              )}
              <button type="submit" className="btn btn-primary" style={{ flex: 1, padding: '10px 16px' }}>
                Verify &amp; Silence Alarm
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

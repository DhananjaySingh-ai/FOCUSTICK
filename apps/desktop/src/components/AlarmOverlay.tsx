import { useMemo, useState } from 'react';
import { BellRing } from 'lucide-react';
import type { TaskItem } from '@focustick/core';

interface AlarmOverlayProps {
  mode: 'constant_reminder' | 'strict_alarm';
  task?: TaskItem | null;
  challengeType?: 'math' | 'typing';
  onDismiss: () => void;
  onCompleteTask?: (taskId: string) => void;
}

export function AlarmOverlay({
  mode,
  task,
  challengeType = 'math',
  onDismiss,
  onCompleteTask,
}: AlarmOverlayProps) {
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  const puzzle = useMemo(() => {
    const a = 17 + Math.floor(Math.random() * 25);
    const b = 13 + Math.floor(Math.random() * 19);
    return {
      question: `${a} × ${b} + 14`,
      expected: String(a * b + 14),
      phrase: 'I WILL STAY FOCUSED TODAY',
    };
  }, []);

  function handleStrictUnlock(e: React.FormEvent) {
    e.preventDefault();
    const expected = challengeType === 'math' ? puzzle.expected : puzzle.phrase;
    if (answer.trim().toUpperCase() === expected.toUpperCase()) {
      onDismiss();
    } else {
      setError('Incorrect answer — complete the challenge to silence the Strict Alarm.');
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fca5a5' }}>
          <BellRing size={22} />
          <strong style={{ fontSize: '1.1rem' }}>
            {mode === 'strict_alarm' ? 'Strict Morning Alarm' : 'Constant Task Reminder'}
          </strong>
        </div>

        {mode === 'constant_reminder' && task ? (
          <>
            <div style={{ fontSize: '1.05rem', fontWeight: 600 }}>{task.title}</div>
            {task.notes && <div style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>{task.notes}</div>}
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
                  Mark Completed
                </button>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleStrictUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
              {challengeType === 'math'
                ? `Solve to silence alarm: ${puzzle.question}`
                : `Type exactly: ${puzzle.phrase}`}
            </div>
            <input
              className="input"
              autoFocus
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Enter answer..."
            />
            {error && <div style={{ color: '#fca5a5', fontSize: '0.82rem' }}>{error}</div>}
            <button type="submit" className="btn btn-primary">
              Verify &amp; Silence Alarm
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellRing,
  Play,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  formatNextAlarmTime,
  type AlarmChallengeType,
  type AlarmItem,
  type AlarmSound,
  type AppSettings,
} from '@focustick/core';
import { soundEngine } from '../audio';
import {
  getNotificationStatus,
  requestNotificationPermission,
  type NotificationStatus,
} from '../notify';

interface AlarmsViewProps {
  alarms: AlarmItem[];
  settings: AppSettings;
  onCreateAlarm: (input: {
    label: string;
    time: string;
    days: number[];
    sound: AlarmSound;
    challengeType: AlarmChallengeType;
    snoozeMinutes: number;
  }) => Promise<void>;
  onUpdateAlarm: (id: string, patch: Partial<AlarmItem>) => Promise<void>;
  onDeleteAlarm: (id: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onTestAlarm: (alarm: AlarmItem) => void;
  onTestNotification: () => Promise<void>;
}

const DAY_CHIPS = [
  { id: 0, short: 'S', full: 'Sun' },
  { id: 1, short: 'M', full: 'Mon' },
  { id: 2, short: 'T', full: 'Tue' },
  { id: 3, short: 'W', full: 'Wed' },
  { id: 4, short: 'T', full: 'Thu' },
  { id: 5, short: 'F', full: 'Fri' },
  { id: 6, short: 'S', full: 'Sat' },
];

const SOUND_LABELS: Record<AlarmSound, string> = {
  chime: 'Gentle Chime',
  bell: 'Crystal Bell',
  pulse: 'Sharp Pulse',
  strict: 'Strict Sweep',
};

const CHALLENGE_LABELS: Record<AlarmChallengeType, string> = {
  none: 'Simple Dismiss',
  math: 'Math Puzzle',
  typing: 'Typing Challenge',
};

export function AlarmsView({
  alarms,
  settings,
  onCreateAlarm,
  onUpdateAlarm,
  onDeleteAlarm,
  onUpdateSettings,
  onTestAlarm,
  onTestNotification,
}: AlarmsViewProps) {
  const [label, setLabel] = useState('');
  const [time, setTime] = useState('07:00');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [sound, setSound] = useState<AlarmSound>('chime');
  const [challengeType, setChallengeType] = useState<AlarmChallengeType>('none');
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationStatus());

  function toggleDay(dayId: number) {
    setDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId].sort()
    );
  }

  async function handleEnableNotifications() {
    const next = await requestNotificationPermission();
    setNotifStatus(next);
    if (next === 'granted' || next === 'native') {
      await onUpdateSettings({ notificationsEnabled: true });
      await onTestNotification();
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    await onCreateAlarm({
      label: label.trim() || 'Focus Alarm',
      time,
      days,
      sound,
      challengeType,
      snoozeMinutes: Math.max(1, Math.min(60, snoozeMinutes || 5)),
    });
    setLabel('');
  }

  const now = new Date();
  const statusChipClass =
    notifStatus === 'native' || notifStatus === 'granted'
      ? 'success'
      : notifStatus === 'denied'
      ? 'urgent'
      : 'medium';
  const statusLabel =
    notifStatus === 'native'
      ? 'Native Desktop Ready'
      : notifStatus === 'granted'
      ? 'Browser Granted'
      : notifStatus === 'denied'
      ? 'Blocked by Browser'
      : notifStatus === 'unsupported'
      ? 'In-App Toasts Only'
      : 'Permission Needed';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Notification Center & Preferences */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={16} color="#818cf8" />
            Notifications &amp; Reminders
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`chip ${statusChipClass}`}>{statusLabel}</span>
            {notifStatus === 'default' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleEnableNotifications()}>
                Enable OS Alerts
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => void onTestNotification()}>
              <BellRing size={13} /> Test Notification
            </button>
          </div>
        </div>

        <div className="grid-2" style={{ gap: 10 }}>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ notificationsEnabled: e.target.checked })}
            />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>Master Notifications</div>
              <div className="muted-text" style={{ fontSize: '0.74rem' }}>
                In-app toasts plus OS / browser alerts
              </div>
            </div>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.alarmSoundEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ alarmSoundEnabled: e.target.checked })}
            />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>Alarm &amp; Chime Audio</div>
              <div className="muted-text" style={{ fontSize: '0.74rem' }}>
                Play synthesized audio for alarms and reminders
              </div>
            </div>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.taskRemindersEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ taskRemindersEnabled: e.target.checked })}
            />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>Task Due Reminders</div>
              <div className="muted-text" style={{ fontSize: '0.74rem' }}>
                Notify when scheduled tasks reach their due time
              </div>
            </div>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.habitRemindersEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ habitRemindersEnabled: e.target.checked })}
            />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>Habit Daily Reminders</div>
              <div className="muted-text" style={{ fontSize: '0.74rem' }}>
                Remind at each habit&apos;s reminder time if not yet done
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Create Alarm Form */}
      <form onSubmit={handleCreate} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlarmClock size={16} color="#f59e0b" />
          Create Alarm
        </span>

        <div className="grid-3" style={{ gap: 10 }}>
          <label className="field-label">
            Label
            <input
              className="input"
              placeholder="e.g. Morning Deep Work"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label className="field-label">
            Time
            <input
              type="time"
              className="input"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
          <label className="field-label">
            Snooze (minutes)
            <input
              type="number"
              className="input"
              min={1}
              max={60}
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(Number(e.target.value) || 5)}
            />
          </label>
        </div>

        <div className="grid-2" style={{ gap: 10 }}>
          <label className="field-label">
            Sound Tone
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                className="input"
                style={{ flex: 1 }}
                value={sound}
                onChange={(e) => setSound(e.target.value as AlarmSound)}
              >
                <option value="chime">Gentle Chime</option>
                <option value="bell">Crystal Bell</option>
                <option value="pulse">Sharp Pulse</option>
                <option value="strict">Strict Sweep</option>
              </select>
              <button
                type="button"
                className="btn btn-icon"
                title="Preview alarm sound"
                aria-label="Preview alarm sound"
                onClick={() => soundEngine.playAlarmTone(sound)}
              >
                <Volume2 size={15} />
              </button>
            </div>
          </label>

          <label className="field-label">
            Dismissal Mode
            <select
              className="input"
              value={challengeType}
              onChange={(e) => setChallengeType(e.target.value as AlarmChallengeType)}
            >
              <option value="none">Simple Dismiss (+ Snooze)</option>
              <option value="math">Math Puzzle Required</option>
              <option value="typing">Typing Challenge Required</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="muted-text" style={{ fontSize: '0.78rem', marginRight: 4 }}>
              Repeat:
            </span>
            {DAY_CHIPS.map((d) => {
              const active = days.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  title={d.full}
                  onClick={() => toggleDay(d.id)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: active ? '1px solid rgba(99,102,241,0.6)' : '1px solid var(--border)',
                    background: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                    color: active ? '#e0e7ff' : 'var(--muted)',
                    fontWeight: 600,
                    fontSize: '0.74rem',
                    cursor: 'pointer',
                  }}
                >
                  {d.short}
                </button>
              );
            })}
            <span className="muted-text" style={{ fontSize: '0.74rem', marginLeft: 4 }}>
              {days.length === 0 ? 'Once' : days.length === 7 ? 'Every day' : `${days.length} days/wk`}
            </span>
          </div>

          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Add Alarm
          </button>
        </div>
      </form>

      {/* Alarm List */}
      {alarms.length === 0 ? (
        <div className="empty-state">
          <AlarmClock size={26} color="#64748b" />
          <strong style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>No alarms scheduled</strong>
          <span style={{ fontSize: '0.82rem' }}>
            Create one-shot or recurring alarms with optional math/typing challenges and snooze above.
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {alarms.map((alarm) => (
            <div
              key={alarm.id}
              className="card card-interactive"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
                opacity: alarm.enabled ? 1 : 0.65,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '1.75rem',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    fontVariantNumeric: 'tabular-nums',
                    color: alarm.enabled ? '#f8fafc' : 'var(--muted)',
                    minWidth: 82,
                  }}
                >
                  {alarm.time}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>{alarm.label}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    <span className={`chip ${alarm.enabled ? 'accent' : ''}`}>
                      {formatNextAlarmTime(alarm, now)}
                    </span>
                    <span className="chip">{SOUND_LABELS[alarm.sound]}</span>
                    <span className={`chip ${alarm.challengeType !== 'none' ? 'urgent' : ''}`}>
                      {CHALLENGE_LABELS[alarm.challengeType]}
                    </span>
                    <span className="chip">
                      {alarm.days.length === 0
                        ? 'Once'
                        : alarm.days.length === 7
                        ? 'Daily'
                        : alarm.days.map((d) => DAY_CHIPS[d].full).join(', ')}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexShrink: 0, marginLeft: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Test this alarm"
                  onClick={() => onTestAlarm(alarm)}
                >
                  <Play size={13} /> Test
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${alarm.enabled ? 'btn-success' : ''}`}
                  onClick={() => void onUpdateAlarm(alarm.id, { enabled: !alarm.enabled })}
                >
                  {alarm.enabled ? 'Active' : 'Off'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-icon"
                  aria-label="Delete alarm"
                  onClick={() => void onDeleteAlarm(alarm.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  isStrictModeLocked,
  type AppSettings,
  type BlockMode,
  type BlockRule,
  type BlockTargetType,
  type Platform,
  type StrictModeState,
} from '@focustick/core';

interface BlockerViewProps {
  rules: BlockRule[];
  strictMode: StrictModeState;
  settings: AppSettings;
  onCreateRule: (rule: Omit<BlockRule, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateRule: (id: string, patch: Partial<BlockRule>) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onEnableStrictMode: (body: { lockType: StrictModeState['lockType']; durationMinutes?: number }) => Promise<void>;
  onUnlockStrictMode: (code?: string) => Promise<void>;
  onUpdateStrictAlarm: (patch: Partial<StrictModeState['strictAlarm']>) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onTestStrictAlarm: () => void;
}

const TYPE_LABELS: Record<BlockTargetType, string> = {
  website: 'Website',
  app: 'App',
  shorts_reels: 'Shorts / Reels',
  keyword: 'Keyword',
  adult_content: 'Adult Filter',
};

const MODE_LABELS: Record<BlockMode, string> = {
  always: 'Always',
  schedule: 'Scheduled',
  daily_limit: 'Daily Limit',
  launch_limit: 'Launch Limit',
  goal_based: 'Goal Unlock',
  pomodoro_only: 'Pomodoro Only',
};

const PLATFORM_LABELS: Record<Platform, string> = {
  all: 'All Platforms',
  windows: 'Windows',
  extension: 'Browser',
  android: 'Android',
};

export function BlockerView({
  rules,
  strictMode,
  settings,
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
  onEnableStrictMode,
  onUnlockStrictMode,
  onUpdateStrictAlarm,
  onUpdateSettings,
  onTestStrictAlarm,
}: BlockerViewProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<BlockTargetType>('website');
  const [targetsText, setTargetsText] = useState('');
  const [mode, setMode] = useState<BlockMode>('always');
  const [platform, setPlatform] = useState<Platform>('all');
  const [dailyLimitMinutes, setDailyLimitMinutes] = useState(20);
  const [launchLimitCount, setLaunchLimitCount] = useState(5);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [reqTasks, setReqTasks] = useState(2);
  const [reqProdMin, setReqProdMin] = useState(30);
  const [rewardMin, setRewardMin] = useState(20);
  const [ruleStrict, setRuleStrict] = useState(true);

  const [strictDuration, setStrictDuration] = useState(60);
  const [unlockInput, setUnlockInput] = useState('');
  const [processes, setProcesses] = useState<Array<{ name: string; title: string }>>([]);
  const [hostsMessage, setHostsMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const locked = isStrictModeLocked(strictMode, new Date());

  async function wrapAction(fn: () => Promise<void>) {
    setErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const targets = targetsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name.trim()) return;

    await wrapAction(async () => {
      await onCreateRule({
        name: name.trim(),
        type,
        targets,
        mode,
        platform,
        schedule: mode === 'schedule' ? { days: [1, 2, 3, 4, 5], startTime, endTime } : undefined,
        dailyLimitMinutes: mode === 'daily_limit' ? dailyLimitMinutes : undefined,
        launchLimitCount: mode === 'launch_limit' ? launchLimitCount : undefined,
        goalConfig:
          mode === 'goal_based'
            ? {
                requiredTasksCompleted: reqTasks,
                requiredProductiveMinutes: reqProdMin,
                rewardMinutes: rewardMin,
                productiveTargets: ['code', 'cursor', 'obsidian', 'notion'],
              }
            : undefined,
        strictMode: ruleStrict,
        enabled: true,
      });
      setName('');
      setTargetsText('');
    });
  }

  async function refreshProcesses() {
    if (!window.focusTickDesktop) {
      setErrorMsg('Running process picker is available in the FocusTick Windows Desktop app (not web preview).');
      return;
    }
    const list = await window.focusTickDesktop.listProcesses();
    setProcesses(list);
  }

  async function handleSyncHosts(enable: boolean) {
    if (!window.focusTickDesktop) {
      setHostsMessage('Windows hosts file blocking is available in the FocusTick Windows Desktop app (not web preview).');
      return;
    }
    const res = await window.focusTickDesktop.syncHosts(enable);
    setHostsMessage(res.message);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {errorMsg && (
        <div className="error-banner" role="alert">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} />
            {errorMsg}
          </span>
          <button type="button" className="btn btn-sm" onClick={() => setErrorMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="grid-2">
        <div
          className={`card ${locked ? 'strict-card-locked' : ''}`}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {locked ? <Lock size={16} color="#fb7185" /> : <Unlock size={16} color="#818cf8" />}
              Strict Mode Guard
            </span>
            <span className={`chip ${locked ? 'urgent' : ''}`}>
              {locked ? `LOCKED • ${strictMode.lockType}` : 'Unlocked'}
            </span>
          </div>

          {!locked ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="muted-text">
                Prevents disabling strict rules, closing FocusTick, or clearing Windows hosts blocks until unlocked.
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="input"
                  style={{ width: 92 }}
                  min={5}
                  max={1440}
                  value={strictDuration}
                  onChange={(e) => setStrictDuration(Number(e.target.value) || 60)}
                />
                <span className="muted-text">min</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    void wrapAction(() => onEnableStrictMode({ lockType: 'timer', durationMinutes: strictDuration }))
                  }
                >
                  <Lock size={14} /> Lock by Timer
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void wrapAction(() => onEnableStrictMode({ lockType: 'challenge' }))}
                >
                  Challenge Lock
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {strictMode.lockType === 'timer' ? (
                <div className="muted-text">
                  Locked until{' '}
                  <strong style={{ color: '#f8fafc' }}>
                    {strictMode.lockedUntil && !Number.isNaN(new Date(strictMode.lockedUntil).getTime())
                      ? new Date(strictMode.lockedUntil).toLocaleString()
                      : 'unlock time'}
                  </strong>
                  . Strict rules and window close are protected.
                </div>
              ) : (
                <>
                  <div className="muted-text">
                    Type friction code <code>{strictMode.challengeCode}</code> to unlock:
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={unlockInput}
                      onChange={(e) => setUnlockInput(e.target.value)}
                      placeholder="Enter challenge code…"
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void wrapAction(() => onUnlockStrictMode(unlockInput))}
                    >
                      Unlock
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          <div
            style={{
              borderTop: '1px solid var(--border)',
              paddingTop: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.86rem' }}>
              <BellRing size={14} color="#f59e0b" /> Strict Morning Alarm
            </span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="chip" style={{ cursor: 'pointer', padding: '6px 10px' }}>
                <input
                  type="checkbox"
                  style={{ accentColor: 'var(--accent)' }}
                  checked={strictMode.strictAlarm.enabled}
                  onChange={(e) => void wrapAction(() => onUpdateStrictAlarm({ enabled: e.target.checked }))}
                />
                Enabled
              </label>
              <input
                type="time"
                className="input"
                style={{ padding: '6px 10px' }}
                value={strictMode.strictAlarm.time}
                onChange={(e) => void wrapAction(() => onUpdateStrictAlarm({ time: e.target.value }))}
              />
              <select
                className="input"
                style={{ padding: '6px 10px' }}
                value={strictMode.strictAlarm.challengeType}
                onChange={(e) =>
                  void wrapAction(() =>
                    onUpdateStrictAlarm({ challengeType: e.target.value as 'math' | 'typing' })
                  )
                }
              >
                <option value="math">Math Puzzle</option>
                <option value="typing">Typing Challenge</option>
              </select>
              <button type="button" className="btn btn-sm" onClick={onTestStrictAlarm}>
                Test Alarm
              </button>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={16} color="#10b981" /> Windows &amp; Browser Enforcement
          </span>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.processBlockingEnabled}
              onChange={(e) => void wrapAction(() => onUpdateSettings({ processBlockingEnabled: e.target.checked }))}
            />
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 500 }}>Windows Process Blocker</div>
              <div className="muted-text" style={{ fontSize: '0.75rem' }}>
                Automatically closes blocked desktop apps (protected apps excluded)
              </div>
            </div>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.blockDuringPomodoro}
              onChange={(e) => void wrapAction(() => onUpdateSettings({ blockDuringPomodoro: e.target.checked }))}
            />
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 500 }}>Auto-enable Pomodoro Rules</div>
              <div className="muted-text" style={{ fontSize: '0.75rem' }}>
                Activates Pomodoro-Only rules during every focus session
              </div>
            </div>
          </label>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 2 }}>
            <button type="button" className="btn btn-sm" onClick={() => void handleSyncHosts(true)}>
              <ShieldCheck size={14} /> Sync Hosts File
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void handleSyncHosts(false)}>
              Clear Hosts
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void refreshProcesses()}>
              <RefreshCw size={14} /> Pick Running App
            </button>
          </div>

          {hostsMessage && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg-input)',
                border: '1px solid var(--border)',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
              }}
            >
              {hostsMessage}
            </div>
          )}

          {processes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 92, overflowY: 'auto' }}>
              {processes.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    setType('app');
                    setTargetsText((prev) => (prev ? `${prev}, ${p.name}` : p.name));
                    if (!name) setName(`Block ${p.name}`);
                  }}
                >
                  + {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleCreate} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="section-heading">Create Blocker Rule</span>
        <div className="grid-3" style={{ gap: 10 }}>
          <input
            className="input"
            placeholder="Rule name (e.g. Limit Reddit 15m)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select className="input" value={type} onChange={(e) => setType(e.target.value as BlockTargetType)}>
            <option value="website">Website / Domain</option>
            <option value="app">Desktop / Android App</option>
            <option value="shorts_reels">Shorts &amp; Reels Blocker</option>
            <option value="keyword">Keyword Filter</option>
            <option value="adult_content">Adult Content Blocker</option>
          </select>
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as BlockMode)}>
            <option value="always">Always Block</option>
            <option value="schedule">Scheduled Hours</option>
            <option value="daily_limit">Daily Usage Limit</option>
            <option value="launch_limit">Daily Launch Limit</option>
            <option value="goal_based">Goal-Based Unlock</option>
            <option value="pomodoro_only">During Pomodoro Only</option>
          </select>
        </div>

        <div className="grid-2" style={{ gap: 10 }}>
          <input
            className="input"
            placeholder={
              type === 'app'
                ? 'Targets: discord, steam, com.instagram.android'
                : type === 'keyword'
                ? 'Keywords: gossip, spoiler, gambling'
                : 'Domains: youtube.com, reddit.com, x.com'
            }
            value={targetsText}
            onChange={(e) => setTargetsText(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="input"
              style={{ flex: 1, minWidth: 130 }}
              value={platform}
              onChange={(e) => setPlatform(e.target.value as Platform)}
            >
              <option value="all">All Platforms</option>
              <option value="windows">Windows Only</option>
              <option value="extension">Browser Only</option>
              <option value="android">Android Only</option>
            </select>
            <label className="chip" style={{ cursor: 'pointer', padding: '7px 10px' }}>
              <input
                type="checkbox"
                style={{ accentColor: 'var(--accent)' }}
                checked={ruleStrict}
                onChange={(e) => setRuleStrict(e.target.checked)}
              />
              Strict Protected
            </label>
            <button type="submit" className="btn btn-primary">
              <Plus size={15} /> Add Rule
            </button>
          </div>
        </div>

        {mode === 'schedule' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '0.84rem', color: 'var(--muted)' }}>
            <span>Weekdays from</span>
            <input type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <span>to</span>
            <input type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        )}
        {mode === 'daily_limit' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '0.84rem', color: 'var(--muted)' }}>
            <span>Max daily minutes:</span>
            <input
              type="number"
              className="input"
              style={{ width: 100 }}
              min={1}
              value={dailyLimitMinutes}
              onChange={(e) => setDailyLimitMinutes(Number(e.target.value) || 15)}
            />
          </div>
        )}
        {mode === 'launch_limit' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '0.84rem', color: 'var(--muted)' }}>
            <span>Max opens/launches per day:</span>
            <input
              type="number"
              className="input"
              style={{ width: 100 }}
              min={1}
              value={launchLimitCount}
              onChange={(e) => setLaunchLimitCount(Number(e.target.value) || 3)}
            />
          </div>
        )}
        {mode === 'goal_based' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: '0.84rem', color: 'var(--muted)' }}>
            <span>Complete</span>
            <input
              type="number"
              className="input"
              style={{ width: 70 }}
              value={reqTasks}
              onChange={(e) => setReqTasks(Number(e.target.value) || 1)}
            />
            <span>tasks &amp;</span>
            <input
              type="number"
              className="input"
              style={{ width: 70 }}
              value={reqProdMin}
              onChange={(e) => setReqProdMin(Number(e.target.value) || 30)}
            />
            <span>productive min to earn</span>
            <input
              type="number"
              className="input"
              style={{ width: 70 }}
              value={rewardMin}
              onChange={(e) => setRewardMin(Number(e.target.value) || 15)}
            />
            <span>min access</span>
          </div>
        )}
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="card card-interactive"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              padding: '14px 16px',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`status-dot ${rule.enabled ? 'online' : 'idle'}`} />
                <ShieldAlert size={15} color={rule.enabled ? '#34d399' : '#64748b'} />
                <strong style={{ fontSize: '0.92rem' }}>{rule.name}</strong>
                <span className="chip">{TYPE_LABELS[rule.type]}</span>
                <span className="chip accent">{MODE_LABELS[rule.mode]}</span>
                <span className="chip">{PLATFORM_LABELS[rule.platform]}</span>
                {rule.strictMode && (
                  <span className="chip urgent">
                    <Lock size={10} /> Strict
                  </span>
                )}
              </div>
              <div className="muted-text" style={{ marginTop: 6, fontSize: '0.78rem' }}>
                Targets: {rule.targets.length > 0 ? rule.targets.join(', ') : 'Built-in pattern matcher'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                className={`btn btn-sm ${rule.enabled ? 'btn-success' : ''}`}
                onClick={() => void wrapAction(() => onUpdateRule(rule.id, { enabled: !rule.enabled }))}
              >
                {rule.enabled ? 'Active' : 'Paused'}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-icon"
                aria-label="Delete rule"
                onClick={() => void wrapAction(() => onDeleteRule(rule.id))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

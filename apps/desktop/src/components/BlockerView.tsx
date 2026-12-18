import { useState } from 'react';
import { Lock, Plus, RefreshCw, ShieldAlert, ShieldCheck, Trash2, Unlock } from 'lucide-react';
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
    if (!window.focusTickDesktop) return;
    const list = await window.focusTickDesktop.listProcesses();
    setProcesses(list);
  }

  async function handleSyncHosts(enable: boolean) {
    if (!window.focusTickDesktop) return;
    const res = await window.focusTickDesktop.syncHosts(enable);
    setHostsMessage(res.message);
  }

  async function wrapAction(fn: () => Promise<void>) {
    setErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {errorMsg && (
        <div className="card" style={{ borderColor: 'var(--danger)', color: '#fecaca' }}>
          {errorMsg}
        </div>
      )}

      <div className="grid-2">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {locked ? <Lock size={17} color="#f59e0b" /> : <Unlock size={17} />}
              Strict Mode (Anti-Bypass Lock)
            </strong>
            <span className={`chip ${locked ? 'urgent' : ''}`}>
              {locked ? `LOCKED (${strictMode.lockType})` : 'Unlocked'}
            </span>
          </div>

          {!locked ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                type="number"
                className="input"
                style={{ width: 95 }}
                min={5}
                max={1440}
                value={strictDuration}
                onChange={(e) => setStrictDuration(Number(e.target.value) || 60)}
              />
              <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>min</span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void wrapAction(() => onEnableStrictMode({ lockType: 'timer', durationMinutes: strictDuration }))}
              >
                Lock by Timer
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void wrapAction(() => onEnableStrictMode({ lockType: 'challenge' }))}
              >
                Lock by Challenge Code
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {strictMode.lockType === 'timer' ? (
                <div style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
                  Locked until{' '}
                  {strictMode.lockedUntil && !Number.isNaN(new Date(strictMode.lockedUntil).getTime())
                    ? new Date(strictMode.lockedUntil).toLocaleString()
                    : 'unlock time'}
                  . Strict rules and app quit are locked.
                </div>
              ) : (
                <>
                  <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                    Type challenge code <code>{strictMode.challengeCode}</code> to unlock:
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={unlockInput}
                      onChange={(e) => setUnlockInput(e.target.value)}
                      placeholder="Enter challenge code"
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

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong>Strict Morning Alarm (Anti-Doomscroll)</strong>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={strictMode.strictAlarm.enabled}
                  onChange={(e) => void onUpdateStrictAlarm({ enabled: e.target.checked })}
                />
                Enabled
              </label>
              <input
                type="time"
                className="input"
                value={strictMode.strictAlarm.time}
                onChange={(e) => void onUpdateStrictAlarm({ time: e.target.value })}
              />
              <select
                className="input"
                value={strictMode.strictAlarm.challengeType}
                onChange={(e) =>
                  void onUpdateStrictAlarm({ challengeType: e.target.value as 'math' | 'typing' })
                }
              >
                <option value="math">Math Puzzle</option>
                <option value="typing">Typing Challenge</option>
              </select>
              <button type="button" className="btn" onClick={onTestStrictAlarm}>
                Test Alarm
              </button>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong>Windows & Browser Enforcement</strong>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={settings.processBlockingEnabled}
              onChange={(e) => void onUpdateSettings({ processBlockingEnabled: e.target.checked })}
            />
            Enforce Windows Desktop Process Blocker (auto-closes blocked apps)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={settings.blockDuringPomodoro}
              onChange={(e) => void onUpdateSettings({ blockDuringPomodoro: e.target.checked })}
            />
            Activate Pomodoro-Only rules automatically during focus timer
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => void handleSyncHosts(true)}>
              <ShieldCheck size={15} /> Sync Windows Hosts Block
            </button>
            <button type="button" className="btn" onClick={() => void handleSyncHosts(false)}>
              Clear Hosts Block
            </button>
            <button type="button" className="btn" onClick={() => void refreshProcesses()}>
              <RefreshCw size={15} /> Pick Running Windows App
            </button>
          </div>
          {hostsMessage && <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{hostsMessage}</div>}
          {processes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 96, overflowY: 'auto' }}>
              {processes.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  className="chip"
                  style={{ cursor: 'pointer', border: 'none' }}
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

      <form onSubmit={handleCreate} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Create Blocker Rule</strong>
        <div className="grid-3">
          <input
            className="input"
            placeholder="Rule name (e.g. Limit Reddit 15m)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select className="input" value={type} onChange={(e) => setType(e.target.value as BlockTargetType)}>
            <option value="website">Website / Domain</option>
            <option value="app">Desktop / Android App</option>
            <option value="shorts_reels">Shorts & Reels Blocker</option>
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

        <div className="grid-2">
          <input
            className="input"
            placeholder={
              type === 'app'
                ? 'Targets (comma-separated): discord, steam, com.instagram.android'
                : type === 'keyword'
                ? 'Keywords (comma-separated): gossip, spoiler, gambling'
                : 'Domains (comma-separated): youtube.com, reddit.com, x.com'
            }
            value={targetsText}
            onChange={(e) => setTargetsText(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <select className="input" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
              <option value="all">All Platforms</option>
              <option value="windows">Windows Only</option>
              <option value="extension">Browser Only</option>
              <option value="android">Android Only</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={ruleStrict}
                onChange={(e) => setRuleStrict(e.target.checked)}
              />
              Strict Protected
            </label>
            <button type="submit" className="btn btn-primary" style={{ marginLeft: 'auto' }}>
              <Plus size={15} /> Add Rule
            </button>
          </div>
        </div>

        {mode === 'schedule' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span>Weekdays from</span>
            <input type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <span>to</span>
            <input type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        )}
        {mode === 'daily_limit' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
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
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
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
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>Complete</span>
            <input
              type="number"
              className="input"
              style={{ width: 70 }}
              value={reqTasks}
              onChange={(e) => setReqTasks(Number(e.target.value) || 1)}
            />
            <span>tasks &</span>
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
            className="card"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={16} color={rule.enabled ? '#10b981' : '#94a3b8'} />
                <strong>{rule.name}</strong>
                <span className="chip">{rule.type}</span>
                <span className="chip">{rule.mode}</span>
                <span className="chip">{rule.platform}</span>
                {rule.strictMode && <span className="chip urgent">Strict</span>}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 4 }}>
                Targets: {rule.targets.length > 0 ? rule.targets.join(', ') : 'Built-in pattern matcher'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`btn ${rule.enabled ? 'btn-success' : ''}`}
                onClick={() => void wrapAction(() => onUpdateRule(rule.id, { enabled: !rule.enabled }))}
              >
                {rule.enabled ? 'Active' : 'Paused'}
              </button>
              <button
                type="button"
                className="btn btn-danger"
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

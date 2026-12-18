import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Flame,
  Inbox,
  ListTodo,
  Lock,
  Plus,
  Shield,
  Timer,
  X,
} from 'lucide-react';
import {
  formatDateKey,
  isAlarmDue,
  type AlarmItem,
  type FocusTickSnapshot,
  type NoisePreset,
  type TaskItem,
} from '@focustick/core';
import { api } from './api';
import { soundEngine } from './audio';
import { sendAppNotification } from './notify';
import { TasksView } from './components/TasksView';
import { CalendarView } from './components/CalendarView';
import { HabitsView } from './components/HabitsView';
import { FocusView } from './components/FocusView';
import { AlarmsView } from './components/AlarmsView';
import { BlockerView } from './components/BlockerView';
import { AnalyticsView } from './components/AnalyticsView';
import { AlarmOverlay } from './components/AlarmOverlay';

type MainTab = 'tasks' | 'calendar' | 'habits' | 'focus' | 'alarms' | 'blocker' | 'analytics';

interface ToastItem {
  id: string;
  title: string;
  body: string;
  variant: 'info' | 'success' | 'warning' | 'danger';
}

const TAB_META: Record<MainTab, { title: string; subtitle: string }> = {
  tasks: { title: 'Task Manager', subtitle: 'Natural-language capture, smart lists, priorities & checklists' },
  calendar: { title: 'Calendar & Time Blocking', subtitle: 'Plan your day hour-by-hour, week, or full month' },
  habits: { title: 'Habit Tracker', subtitle: 'Daily consistency, streak momentum & 14-day heatmap' },
  focus: { title: 'Focus Studio', subtitle: 'Deep work Pomodoro timer with ambient soundscapes' },
  alarms: { title: 'Alarms & Notifications', subtitle: 'Scheduled alarms, snooze, challenges & reminder controls' },
  blocker: { title: 'Site, App & Shorts Blocker', subtitle: 'Distraction rules, Windows enforcement & Strict Mode' },
  analytics: { title: 'Screen Time & Insights', subtitle: 'Daily focus output, blocked attempts & usage breakdown' },
};

export default function App() {
  const [snapshot, setSnapshot] = useState<FocusTickSnapshot | null>(null);
  const [tab, setTab] = useState<MainTab>('tasks');
  const [taskFilter, setTaskFilter] = useState<string>('today');
  const [newListName, setNewListName] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Toast notifications stack
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback(
    (title: string, body: string, variant: ToastItem['variant'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, body, variant }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  // Pomodoro state
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [workMinutes, setWorkMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [noisePreset, setNoisePreset] = useState<NoisePreset>('rain');
  const [noiseVolume, setNoiseVolume] = useState(0.25);

  // Alarm overlay state
  const [activeAlarm, setActiveAlarm] = useState<{
    mode: 'constant_reminder' | 'strict_alarm' | 'custom_alarm';
    isTest?: boolean;
    task?: TaskItem;
    alarm?: AlarmItem;
  } | null>(null);
  const triggeredTaskReminders = useRef<Set<string>>(new Set());
  const triggeredHabitReminders = useRef<Set<string>>(new Set());
  const completingPomodoroId = useRef<string | null>(null);

  const safeRun = useCallback(async (fn: () => Promise<void>) => {
    try {
      setActionError(null);
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed';
      setActionError(msg);
      pushToast('Action failed', msg, 'danger');
    }
  }, [pushToast]);

  const refresh = useCallback(async () => {
    try {
      const snap = await api.getSnapshot();
      setSnapshot(snap);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to FocusTick API');
    }
  }, []);

  const fireNotification = useCallback(
    async (title: string, body: string, opts?: { variant?: ToastItem['variant']; chime?: boolean; bringToFront?: boolean }) => {
      const settings = snapshot?.settings;
      if (settings && settings.notificationsEnabled === false) return;
      pushToast(title, body, opts?.variant ?? 'info');
      if (opts?.chime && (settings?.alarmSoundEnabled ?? true)) {
        soundEngine.playNotificationChime();
      }
      await sendAppNotification({ title, body, bringToFront: opts?.bringToFront });
    },
    [pushToast, snapshot?.settings]
  );

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    return () => {
      soundEngine.stopAlarmLoop();
      soundEngine.stopWhiteNoise();
    };
  }, []);

  const activePomodoro = snapshot?.pomodoroSessions.find((s) => s.endedAt === null) ?? null;

  // Pomodoro countdown ticker
  useEffect(() => {
    if (!activePomodoro) {
      completingPomodoroId.current = null;
      return;
    }
    const id = window.setInterval(() => {
      const started = new Date(activePomodoro.startedAt).getTime();
      const total = activePomodoro.workMinutes * 60;
      const elapsed = Math.floor((Date.now() - started) / 1000);
      const remaining = Math.max(0, total - elapsed);
      setSecondsLeft(remaining);
      if (remaining === 0 && completingPomodoroId.current !== activePomodoro.id) {
        completingPomodoroId.current = activePomodoro.id;
        soundEngine.stopWhiteNoise();
        if (snapshot?.settings.alarmSoundEnabled ?? true) {
          soundEngine.playBeep();
        }
        void api
          .completePomodoro(activePomodoro.id, true)
          .then(() => refresh())
          .catch((err) => {
            completingPomodoroId.current = null;
            setActionError(err instanceof Error ? err.message : 'Failed to complete Pomodoro');
          });
        void fireNotification(
          'Focus Session Complete!',
          activePomodoro.taskTitle ?? 'Great deep work session.',
          { variant: 'success', bringToFront: true }
        );
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePomodoro, fireNotification, refresh, snapshot?.settings.alarmSoundEnabled]);

  // Live Alarm, Task Reminder & Habit Reminder engine (every 5s)
  useEffect(() => {
    if (!snapshot) return;
    const checkAll = () => {
      const now = new Date();
      const todayKey = formatDateKey(now);
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const soundOn = snapshot.settings.alarmSoundEnabled ?? true;

      // 1. Custom Alarms (if no overlay already ringing)
      if (!activeAlarm) {
        const dueAlarm = (snapshot.alarms ?? []).find((a) => isAlarmDue(a, now));
        if (dueAlarm) {
          setActiveAlarm({ mode: 'custom_alarm', alarm: dueAlarm });
          if (soundOn) soundEngine.startAlarmLoop(dueAlarm.sound);
          void fireNotification(`Alarm • ${dueAlarm.time}`, dueAlarm.label, {
            variant: 'warning',
            bringToFront: true,
          });
          return;
        }
      }

      // 2. Strict Morning Alarm
      if (!activeAlarm) {
        const alarm = snapshot.strictMode.strictAlarm;
        if (alarm.enabled && alarm.lastDismissedDate !== todayKey && hhmm === alarm.time) {
          setActiveAlarm({ mode: 'strict_alarm' });
          if (soundOn) soundEngine.startAlarmLoop('strict');
          void fireNotification('Strict Morning Alarm', 'Solve the challenge to silence the alarm.', {
            variant: 'danger',
            bringToFront: true,
          });
          return;
        }
      }

      // 3. Task Reminders (constant persistent alarm + regular gentle notification)
      if (snapshot.settings.taskRemindersEnabled ?? true) {
        for (const task of snapshot.tasks) {
          if (task.completedAt) continue;
          const targetIso = task.reminderAt ?? task.dueAt;
          if (!targetIso) continue;
          const targetMs = new Date(targetIso).getTime();
          if (Number.isNaN(targetMs) || targetMs > now.getTime()) continue;

          const dedupeKey = `${task.id}:${targetIso}`;
          if (triggeredTaskReminders.current.has(dedupeKey)) continue;

          if (task.constantReminder && !activeAlarm) {
            triggeredTaskReminders.current.add(dedupeKey);
            setActiveAlarm({ mode: 'constant_reminder', task });
            if (soundOn) soundEngine.startAlarmLoop('strict');
            void fireNotification('Constant Task Reminder', task.title, {
              variant: 'danger',
              bringToFront: true,
            });
            break;
          }

          // Regular task reminder (notify if due within last 5 minutes)
          if (!task.constantReminder && now.getTime() - targetMs <= 300_000) {
            triggeredTaskReminders.current.add(dedupeKey);
            void fireNotification('Task Due Now', task.title, { variant: 'info', chime: true });
          }
        }
      }

      // 4. Habit Reminders
      if (snapshot.settings.habitRemindersEnabled ?? true) {
        for (const habit of snapshot.habits) {
          if (habit.archived || !habit.reminderTime || habit.reminderTime !== hhmm) continue;
          const todayCount = habit.logs[todayKey] ?? 0;
          if (todayCount >= habit.targetPerDay) continue;
          const dedupeKey = `${habit.id}:${todayKey}:${habit.reminderTime}`;
          if (triggeredHabitReminders.current.has(dedupeKey)) continue;
          triggeredHabitReminders.current.add(dedupeKey);
          void fireNotification('Habit Reminder', `Time for: ${habit.name}`, {
            variant: 'info',
            chime: true,
          });
        }
      }
    };

    const id = window.setInterval(checkAll, 5000);
    return () => window.clearInterval(id);
  }, [snapshot, activeAlarm, fireNotification]);

  if (!snapshot) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: 'radial-gradient(circle at 50% 35%, rgba(99,102,241,0.12), transparent 55%), var(--bg)',
        }}
      >
        <div className="card" style={{ width: 'min(420px, 90vw)', textAlign: 'center', padding: 32 }}>
          <div className="brand-mark" style={{ width: 44, height: 44, margin: '0 auto 14px', borderRadius: 12 }}>
            <Shield size={22} />
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem', letterSpacing: '-0.02em' }}>Starting FocusTick…</h2>
          <p className="muted-text" style={{ margin: 0 }}>
            Connecting to local sync &amp; blocker engine on 127.0.0.1:47821
          </p>
          {loadError && (
            <div className="error-banner" style={{ marginTop: 16, textAlign: 'left' }}>
              <span>{loadError}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayEnd = todayStart + 86_400_000;
  const activeTasksCount = snapshot.tasks.filter((t) => !t.completedAt).length;
  const todayTasksCount = snapshot.tasks.filter(
    (t) => !t.completedAt && t.dueAt && !Number.isNaN(new Date(t.dueAt).getTime()) && new Date(t.dueAt).getTime() < todayEnd
  ).length;
  const enabledRulesCount = snapshot.blockRules.filter((r) => r.enabled).length;
  const activeAlarmsCount = (snapshot.alarms ?? []).filter((a) => a.enabled).length;
  const meta = TAB_META[tab];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-left">
            <div className="brand-mark">
              <Shield size={16} />
            </div>
            <div>
              <div className="brand-name">FocusTick</div>
              <div className="brand-sub">Deep Work Suite</div>
            </div>
          </div>
        </div>

        <div className="nav-section-title">Workspace</div>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'today' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('today');
          }}
        >
          <span className="nav-btn-left">
            <Inbox size={16} />
            <span className="nav-btn-label">Today</span>
          </span>
          {todayTasksCount > 0 && <span className="badge">{todayTasksCount}</span>}
        </button>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'next7' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('next7');
          }}
        >
          <span className="nav-btn-left">
            <CalendarDays size={16} />
            <span className="nav-btn-label">Next 7 Days</span>
          </span>
        </button>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('all');
          }}
        >
          <span className="nav-btn-left">
            <ListTodo size={16} />
            <span className="nav-btn-label">All Active</span>
          </span>
          <span className="badge">{activeTasksCount}</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'completed' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('completed');
          }}
        >
          <span className="nav-btn-left">
            <CheckCircle2 size={16} />
            <span className="nav-btn-label">Completed</span>
          </span>
        </button>

        <div className="nav-section-title">Focus &amp; Blocking</div>
        <button type="button" className={`nav-btn ${tab === 'calendar' ? 'active' : ''}`} onClick={() => setTab('calendar')}>
          <span className="nav-btn-left">
            <Calendar size={16} />
            <span className="nav-btn-label">Calendar</span>
          </span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'habits' ? 'active' : ''}`} onClick={() => setTab('habits')}>
          <span className="nav-btn-left">
            <Flame size={16} />
            <span className="nav-btn-label">Habits</span>
          </span>
          <span className="badge">{snapshot.habits.length}</span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'focus' ? 'active' : ''}`} onClick={() => setTab('focus')}>
          <span className="nav-btn-left">
            <Timer size={16} />
            <span className="nav-btn-label">Focus Studio</span>
          </span>
          {activePomodoro && <span className="badge badge-live">LIVE</span>}
        </button>
        <button type="button" className={`nav-btn ${tab === 'alarms' ? 'active' : ''}`} onClick={() => setTab('alarms')}>
          <span className="nav-btn-left">
            <AlarmClock size={16} />
            <span className="nav-btn-label">Alarms</span>
          </span>
          {activeAlarmsCount > 0 && <span className="badge">{activeAlarmsCount}</span>}
        </button>
        <button type="button" className={`nav-btn ${tab === 'blocker' ? 'active' : ''}`} onClick={() => setTab('blocker')}>
          <span className="nav-btn-left">
            <Shield size={16} />
            <span className="nav-btn-label">Blocker</span>
          </span>
          <span className="badge">{enabledRulesCount}</span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
          <span className="nav-btn-left">
            <BarChart3 size={16} />
            <span className="nav-btn-label">Screen Time</span>
          </span>
        </button>

        <div className="nav-section-title">Lists</div>
        {snapshot.lists.map((list) => {
          const count = snapshot.tasks.filter((t) => !t.completedAt && t.listId === list.id).length;
          return (
            <button
              key={list.id}
              type="button"
              className={`nav-btn ${tab === 'tasks' && taskFilter === list.id ? 'active' : ''}`}
              onClick={() => {
                setTab('tasks');
                setTaskFilter(list.id);
              }}
            >
              <span className="nav-btn-left">
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 99,
                    background: list.color,
                    boxShadow: `0 0 8px ${list.color}66`,
                    flexShrink: 0,
                  }}
                />
                <span className="nav-btn-label">{list.name}</span>
              </span>
              {count > 0 && <span className="badge">{count}</span>}
            </button>
          );
        })}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const trimmed = newListName.trim();
            if (!trimmed) return;
            await safeRun(async () => {
              await api.createList({ name: trimmed });
              setNewListName('');
              await refresh();
              pushToast('List created', `Added list "${trimmed}"`, 'success');
            });
          }}
          style={{ display: 'flex', gap: 6, marginTop: 8, padding: '0 2px' }}
        >
          <input
            className="input"
            style={{ flex: 1, minWidth: 0, padding: '6px 9px', fontSize: '0.8rem' }}
            placeholder="New list…"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
          />
          <button type="submit" className="btn btn-icon" title="Create list" aria-label="Create list">
            <Plus size={14} />
          </button>
        </form>

        <div className="sidebar-footer">
          <div className="sync-pill">
            <span className={`status-dot ${loadError ? 'offline' : 'online'}`} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {loadError ? 'API Offline' : 'Local Sync • 47821'}
            </span>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title-group">
            <span className="topbar-title">{meta.title}</span>
            <span className="topbar-sub">{meta.subtitle}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {snapshot.strictMode.active && (
              <span className="chip urgent">
                <Lock size={11} /> Strict Mode Locked
              </span>
            )}
            {activePomodoro && (
              <button
                type="button"
                className="chip medium"
                style={{ cursor: 'pointer', fontVariantNumeric: 'tabular-nums' }}
                onClick={() => setTab('focus')}
              >
                <Timer size={11} />
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
              </button>
            )}
            <button
              type="button"
              className="chip"
              style={{ cursor: 'pointer' }}
              title="Open Alarms & Notifications"
              onClick={() => setTab('alarms')}
            >
              <Bell size={11} />
              {activeAlarmsCount > 0 ? `${activeAlarmsCount} alarm${activeAlarmsCount > 1 ? 's' : ''}` : 'Alerts'}
            </button>
            <span className="chip">
              <span className={`status-dot ${loadError ? 'offline' : 'online'}`} />
              {loadError ? 'Disconnected' : 'Protected'}
            </span>
          </div>
        </header>

        <main className="content-scroll">
          <div className="content-inner">
            {(loadError || actionError) && (
              <div className="error-banner" role="alert">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={16} />
                  {actionError ?? loadError}
                </span>
                {actionError && (
                  <button type="button" className="btn btn-sm" onClick={() => setActionError(null)}>
                    Dismiss
                  </button>
                )}
              </div>
            )}

            {tab === 'tasks' && (
              <TasksView
                tasks={snapshot.tasks}
                lists={snapshot.lists}
                activeFilter={taskFilter}
                onCreateTask={(rawInput, listId) =>
                  safeRun(async () => {
                    const created = await api.createTask({ rawInput, listId });
                    await refresh();
                    pushToast('Task added', created.title, 'success');
                  })
                }
                onToggleTask={(id) =>
                  safeRun(async () => {
                    await api.toggleTask(id);
                    await refresh();
                  })
                }
                onUpdateTask={(id, patch) =>
                  safeRun(async () => {
                    await api.updateTask(id, patch);
                    await refresh();
                  })
                }
                onDeleteTask={(id) =>
                  safeRun(async () => {
                    await api.deleteTask(id);
                    await refresh();
                  })
                }
                onStartPomodoroForTask={(task) => {
                  setSelectedTaskId(task.id);
                  setTab('focus');
                }}
              />
            )}

            {tab === 'calendar' && (
              <CalendarView
                tasks={snapshot.tasks}
                onScheduleTask={(id, dueAt) =>
                  safeRun(async () => {
                    await api.updateTask(id, { dueAt, reminderAt: dueAt });
                    await refresh();
                    pushToast('Task scheduled', 'Time block updated on calendar', 'success');
                  })
                }
                onToggleTask={(id) =>
                  safeRun(async () => {
                    await api.toggleTask(id);
                    await refresh();
                  })
                }
              />
            )}

            {tab === 'habits' && (
              <HabitsView
                habits={snapshot.habits}
                onCreateHabit={(input) =>
                  safeRun(async () => {
                    await api.createHabit(input);
                    await refresh();
                    pushToast('Habit created', input.name, 'success');
                  })
                }
                onCheckIn={(id, dateKey, delta) =>
                  safeRun(async () => {
                    await api.checkInHabit(id, dateKey, delta);
                    await refresh();
                  })
                }
                onDeleteHabit={(id) =>
                  safeRun(async () => {
                    await api.deleteHabit(id);
                    await refresh();
                  })
                }
              />
            )}

            {tab === 'focus' && (
              <FocusView
                tasks={snapshot.tasks}
                sessions={snapshot.pomodoroSessions}
                activeSession={activePomodoro}
                secondsLeft={activePomodoro ? secondsLeft : workMinutes * 60}
                selectedTaskId={selectedTaskId}
                workMinutes={workMinutes}
                breakMinutes={breakMinutes}
                noisePreset={noisePreset}
                noiseVolume={noiseVolume}
                onSelectTaskId={setSelectedTaskId}
                onChangeWorkMinutes={(m) => {
                  const clamped = Math.max(1, Math.min(180, Math.round(m) || 25));
                  setWorkMinutes(clamped);
                  setSecondsLeft(clamped * 60);
                }}
                onChangeBreakMinutes={(m) => {
                  setBreakMinutes(Math.max(1, Math.min(60, Math.round(m) || 5)));
                }}
                onChangeNoisePreset={(p) => {
                  setNoisePreset(p);
                  if (activePomodoro) soundEngine.startWhiteNoise(p, noiseVolume);
                }}
                onChangeNoiseVolume={(v) => {
                  setNoiseVolume(v);
                  soundEngine.setVolume(v);
                }}
                onStart={() =>
                  safeRun(async () => {
                    const linked = snapshot.tasks.find((t) => t.id === selectedTaskId);
                    await api.startPomodoro({
                      taskId: linked?.id ?? null,
                      taskTitle: linked?.title ?? null,
                      workMinutes,
                      breakMinutes,
                      soundPreset: noisePreset,
                    });
                    setSecondsLeft(workMinutes * 60);
                    soundEngine.startWhiteNoise(noisePreset, noiseVolume);
                    await refresh();
                    pushToast('Focus started', `${workMinutes}m deep work session active`, 'info');
                  })
                }
                onStop={(completed) =>
                  safeRun(async () => {
                    if (!activePomodoro) return;
                    soundEngine.stopWhiteNoise();
                    await api.completePomodoro(activePomodoro.id, completed);
                    await refresh();
                    pushToast(
                      completed ? 'Session completed' : 'Session ended',
                      completed ? 'Great work staying focused!' : 'Focus session stopped early',
                      completed ? 'success' : 'warning'
                    );
                  })
                }
              />
            )}

            {tab === 'alarms' && (
              <AlarmsView
                alarms={snapshot.alarms ?? []}
                settings={snapshot.settings}
                onCreateAlarm={(input) =>
                  safeRun(async () => {
                    await api.createAlarm(input);
                    await refresh();
                    pushToast('Alarm saved', `${input.label} set for ${input.time}`, 'success');
                  })
                }
                onUpdateAlarm={(id, patch) =>
                  safeRun(async () => {
                    await api.updateAlarm(id, patch);
                    await refresh();
                  })
                }
                onDeleteAlarm={(id) =>
                  safeRun(async () => {
                    await api.deleteAlarm(id);
                    await refresh();
                  })
                }
                onUpdateSettings={(patch) =>
                  safeRun(async () => {
                    await api.updateSettings(patch);
                    await refresh();
                  })
                }
                onTestAlarm={(alarm) => {
                  setActiveAlarm({ mode: 'custom_alarm', isTest: true, alarm });
                  if (snapshot.settings.alarmSoundEnabled ?? true) {
                    soundEngine.startAlarmLoop(alarm.sound);
                  }
                }}
                onTestNotification={async () => {
                  await fireNotification(
                    'FocusTick Notification Test',
                    'Alarms, task reminders, and habit alerts are working!',
                    { variant: 'success', chime: true }
                  );
                }}
              />
            )}

            {tab === 'blocker' && (
              <BlockerView
                rules={snapshot.blockRules}
                strictMode={snapshot.strictMode}
                settings={snapshot.settings}
                onCreateRule={async (rule) => {
                  await api.createRule(rule);
                  await refresh();
                  pushToast('Rule created', rule.name, 'success');
                }}
                onUpdateRule={async (id, patch) => {
                  await api.updateRule(id, patch);
                  await refresh();
                }}
                onDeleteRule={async (id) => {
                  await api.deleteRule(id);
                  await refresh();
                }}
                onEnableStrictMode={async (body) => {
                  await api.enableStrictMode(body);
                  await refresh();
                  pushToast('Strict Mode Locked', `Protection active (${body.lockType})`, 'warning');
                }}
                onUnlockStrictMode={async (code) => {
                  await api.unlockStrictMode(code);
                  await refresh();
                  pushToast('Strict Mode Unlocked', 'Rules can now be edited', 'success');
                }}
                onUpdateStrictAlarm={async (patch) => {
                  await api.updateStrictAlarm(patch);
                  await refresh();
                }}
                onUpdateSettings={async (patch) => {
                  await api.updateSettings(patch);
                  await refresh();
                }}
                onTestStrictAlarm={() => {
                  setActiveAlarm({ mode: 'strict_alarm', isTest: true });
                  if (snapshot.settings.alarmSoundEnabled ?? true) {
                    soundEngine.startAlarmLoop('strict');
                  }
                }}
              />
            )}

            {tab === 'analytics' && (
              <AnalyticsView
                usageEntries={snapshot.usageEntries}
                tasks={snapshot.tasks}
                pomodoroSessions={snapshot.pomodoroSessions}
              />
            )}
          </div>
        </main>
      </div>

      {/* Live In-App Toast Notification Stack */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.variant}`}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <strong style={{ fontSize: '0.84rem', color: '#f8fafc' }}>{toast.title}</strong>
                <span className="muted-text" style={{ fontSize: '0.76rem' }}>{toast.body}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                style={{ minWidth: 24, minHeight: 24, padding: 2 }}
                aria-label="Close notification"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {activeAlarm && (
        <AlarmOverlay
          mode={activeAlarm.mode}
          task={activeAlarm.task}
          alarm={activeAlarm.alarm}
          challengeType={snapshot.strictMode.strictAlarm.challengeType}
          onCompleteTask={(taskId) => {
            void safeRun(async () => {
              await api.toggleTask(taskId);
              await refresh();
            });
          }}
          onSnooze={
            activeAlarm.mode === 'custom_alarm' && activeAlarm.alarm
              ? () => {
                  const targetAlarm = activeAlarm.alarm!;
                  soundEngine.stopAlarmLoop();
                  setActiveAlarm(null);
                  if (!activeAlarm.isTest) {
                    void safeRun(async () => {
                      await api.snoozeAlarm(targetAlarm.id);
                      await refresh();
                      pushToast('Alarm snoozed', `Will ring again in ${targetAlarm.snoozeMinutes}m`, 'info');
                    });
                  } else {
                    pushToast('Test alarm snoozed', `In real use, snoozes for ${targetAlarm.snoozeMinutes}m`, 'info');
                  }
                }
              : undefined
          }
          onDismiss={() => {
            soundEngine.stopAlarmLoop();
            if (activeAlarm.mode === 'strict_alarm' && !activeAlarm.isTest) {
              void safeRun(async () => {
                await api.updateStrictAlarm({ lastDismissedDate: formatDateKey(new Date()) });
                await refresh();
              });
            } else if (activeAlarm.mode === 'custom_alarm' && activeAlarm.alarm && !activeAlarm.isTest) {
              const alarmId = activeAlarm.alarm.id;
              void safeRun(async () => {
                await api.dismissAlarm(alarmId);
                await refresh();
              });
            }
            setActiveAlarm(null);
          }}
        />
      )}
    </div>
  );
}

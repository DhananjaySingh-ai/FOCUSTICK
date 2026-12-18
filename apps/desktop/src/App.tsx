import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Flame,
  ListTodo,
  Plus,
  Shield,
  Timer,
} from 'lucide-react';
import {
  formatDateKey,
  type FocusTickSnapshot,
  type NoisePreset,
  type TaskItem,
} from '@focustick/core';
import { api } from './api';
import { soundEngine } from './audio';
import { TasksView } from './components/TasksView';
import { CalendarView } from './components/CalendarView';
import { HabitsView } from './components/HabitsView';
import { FocusView } from './components/FocusView';
import { BlockerView } from './components/BlockerView';
import { AnalyticsView } from './components/AnalyticsView';
import { AlarmOverlay } from './components/AlarmOverlay';

type MainTab = 'tasks' | 'calendar' | 'habits' | 'focus' | 'blocker' | 'analytics';

export default function App() {
  const [snapshot, setSnapshot] = useState<FocusTickSnapshot | null>(null);
  const [tab, setTab] = useState<MainTab>('tasks');
  const [taskFilter, setTaskFilter] = useState<string>('today');
  const [newListName, setNewListName] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Pomodoro state
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [workMinutes, setWorkMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [noisePreset, setNoisePreset] = useState<NoisePreset>('rain');
  const [noiseVolume, setNoiseVolume] = useState(0.25);

  // Alarm overlay state
  const [activeAlarm, setActiveAlarm] = useState<{
    mode: 'constant_reminder' | 'strict_alarm';
    isTest?: boolean;
    task?: TaskItem;
  } | null>(null);
  const [triggeredReminders, setTriggeredReminders] = useState<Record<string, boolean>>({});
  const completingPomodoroId = useRef<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const safeRun = useCallback(async (fn: () => Promise<void>) => {
    try {
      setActionError(null);
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const snap = await api.getSnapshot();
      setSnapshot(snap);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to FocusTick API');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const activePomodoro = snapshot?.pomodoroSessions.find((s) => s.endedAt === null) ?? null;

  useEffect(() => {
    return () => {
      soundEngine.stopAlarmLoop();
      soundEngine.stopWhiteNoise();
    };
  }, []);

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
        soundEngine.playBeep();
        void api
          .completePomodoro(activePomodoro.id, true)
          .then(() => refresh())
          .catch((err) => {
            completingPomodoroId.current = null;
            setActionError(err instanceof Error ? err.message : 'Failed to complete Pomodoro');
          });
        void window.focusTickDesktop?.notify({
          title: 'Focus Session Complete!',
          body: activePomodoro.taskTitle ?? 'Great deep work session.',
          bringToFront: true,
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePomodoro, refresh]);

  // Constant Reminders & Strict Alarm checker
  useEffect(() => {
    if (!snapshot) return;
    const checkReminders = () => {
      const now = new Date();
      for (const task of snapshot.tasks) {
        if (task.completedAt || !task.constantReminder || !task.dueAt) continue;
        if (triggeredReminders[task.id]) continue;
        if (new Date(task.dueAt).getTime() <= now.getTime()) {
          setTriggeredReminders((prev) => ({ ...prev, [task.id]: true }));
          setActiveAlarm({ mode: 'constant_reminder', task });
          soundEngine.startAlarmLoop();
          void window.focusTickDesktop?.notify({
            title: 'Constant Reminder',
            body: task.title,
            bringToFront: true,
          });
          break;
        }
      }

      const alarm = snapshot.strictMode.strictAlarm;
      const todayKey = formatDateKey(now);
      if (alarm.enabled && alarm.lastDismissedDate !== todayKey) {
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        if (hhmm === alarm.time && !activeAlarm) {
          setActiveAlarm({ mode: 'strict_alarm' });
          soundEngine.startAlarmLoop();
          void window.focusTickDesktop?.notify({
            title: 'Strict Morning Alarm',
            body: 'Solve the challenge to silence the alarm.',
            bringToFront: true,
          });
        }
      }
    };
    const id = window.setInterval(checkReminders, 10_000);
    return () => window.clearInterval(id);
  }, [snapshot, triggeredReminders, activeAlarm]);

  if (!snapshot) {
    return (
      <div style={{ padding: 40 }}>
        <h2>Starting FocusTick…</h2>
        {loadError && <p style={{ color: '#fca5a5' }}>{loadError}</p>}
      </div>
    );
  }

  const activeTasksCount = snapshot.tasks.filter((t) => !t.completedAt).length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <Shield size={20} color="#6366f1" />
          <span>FocusTick</span>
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
          <span className="nav-btn-left"><CheckSquare size={16} /> Today</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'next7' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('next7');
          }}
        >
          <span className="nav-btn-left"><ListTodo size={16} /> Next 7 Days</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${tab === 'tasks' && taskFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            setTab('tasks');
            setTaskFilter('all');
          }}
        >
          <span className="nav-btn-left"><ListTodo size={16} /> All Active</span>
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
          <span className="nav-btn-left"><CheckSquare size={16} /> Completed</span>
        </button>

        <div className="nav-section-title">Productivity &amp; Blocking</div>
        <button type="button" className={`nav-btn ${tab === 'calendar' ? 'active' : ''}`} onClick={() => setTab('calendar')}>
          <span className="nav-btn-left"><Calendar size={16} /> Calendar &amp; Blocks</span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'habits' ? 'active' : ''}`} onClick={() => setTab('habits')}>
          <span className="nav-btn-left"><Flame size={16} /> Habit Tracker</span>
          <span className="badge">{snapshot.habits.length}</span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'focus' ? 'active' : ''}`} onClick={() => setTab('focus')}>
          <span className="nav-btn-left"><Timer size={16} /> Focus &amp; Noise</span>
          {activePomodoro && <span className="badge">LIVE</span>}
        </button>
        <button type="button" className={`nav-btn ${tab === 'blocker' ? 'active' : ''}`} onClick={() => setTab('blocker')}>
          <span className="nav-btn-left"><Shield size={16} /> Site/App Blocker</span>
          <span className="badge">{snapshot.blockRules.filter((r) => r.enabled).length}</span>
        </button>
        <button type="button" className={`nav-btn ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
          <span className="nav-btn-left"><BarChart3 size={16} /> Screen Time</span>
        </button>

        <div className="nav-section-title">Lists</div>
        {snapshot.lists.map((list) => (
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
              <span style={{ width: 9, height: 9, borderRadius: 99, background: list.color }} />
              {list.name}
            </span>
          </button>
        ))}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newListName.trim()) return;
            await safeRun(async () => {
              await api.createList({ name: newListName.trim() });
              setNewListName('');
              await refresh();
            });
          }}
          style={{ display: 'flex', gap: 6, marginTop: 4 }}
        >
          <input
            className="input"
            style={{ flex: 1, padding: '6px 8px', fontSize: '0.82rem' }}
            placeholder="New list..."
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
          />
          <button type="submit" className="btn" style={{ padding: '6px 8px' }}>
            <Plus size={14} />
          </button>
        </form>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <strong>
            {tab === 'tasks' && 'Task Manager'}
            {tab === 'calendar' && 'Calendar & Time Blocking'}
            {tab === 'habits' && 'Habit Tracker'}
            {tab === 'focus' && 'Pomodoro Timer & Focus Sounds'}
            {tab === 'blocker' && 'Stay Focused — Site, App & Shorts Blocker'}
            {tab === 'analytics' && 'Screen Time & Focus Analytics'}
          </strong>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {snapshot.strictMode.active && <span className="chip urgent">STRICT MODE ACTIVE</span>}
            {activePomodoro && (
              <span className="chip medium">
                Focus: {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
              </span>
            )}
            <span className="chip">Sync API: 127.0.0.1:47821</span>
          </div>
        </header>

        <main className="content-scroll">
          {(loadError || actionError) && (
            <div
              className="card"
              style={{
                borderColor: 'var(--danger)',
                color: '#fecaca',
                marginBottom: 14,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{actionError ?? loadError}</span>
              {actionError && (
                <button type="button" className="btn" onClick={() => setActionError(null)}>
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
              onCreateTask={async (rawInput, listId) => {
                await api.createTask({ rawInput, listId });
                await refresh();
              }}
              onToggleTask={async (id) => {
                await api.toggleTask(id);
                await refresh();
              }}
              onUpdateTask={async (id, patch) => {
                await api.updateTask(id, patch);
                await refresh();
              }}
              onDeleteTask={async (id) => {
                await api.deleteTask(id);
                await refresh();
              }}
              onStartPomodoroForTask={(task) => {
                setSelectedTaskId(task.id);
                setTab('focus');
              }}
            />
          )}

          {tab === 'calendar' && (
            <CalendarView
              tasks={snapshot.tasks}
              onScheduleTask={async (id, dueAt) => {
                await api.updateTask(id, { dueAt, reminderAt: dueAt });
                await refresh();
              }}
              onToggleTask={async (id) => {
                await api.toggleTask(id);
                await refresh();
              }}
            />
          )}

          {tab === 'habits' && (
            <HabitsView
              habits={snapshot.habits}
              onCreateHabit={async (input) => {
                await api.createHabit(input);
                await refresh();
              }}
              onCheckIn={async (id, dateKey, delta) => {
                await api.checkInHabit(id, dateKey, delta);
                await refresh();
              }}
              onDeleteHabit={async (id) => {
                await api.deleteHabit(id);
                await refresh();
              }}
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
                setWorkMinutes(m);
                setSecondsLeft(m * 60);
              }}
              onChangeBreakMinutes={setBreakMinutes}
              onChangeNoisePreset={(p) => {
                setNoisePreset(p);
                if (activePomodoro) soundEngine.startWhiteNoise(p, noiseVolume);
              }}
              onChangeNoiseVolume={(v) => {
                setNoiseVolume(v);
                soundEngine.setVolume(v);
              }}
              onStart={async () => {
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
              }}
              onStop={async (completed) => {
                if (!activePomodoro) return;
                soundEngine.stopWhiteNoise();
                await api.completePomodoro(activePomodoro.id, completed);
                await refresh();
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
              }}
              onUnlockStrictMode={async (code) => {
                await api.unlockStrictMode(code);
                await refresh();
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
                soundEngine.startAlarmLoop();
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
        </main>
      </div>

      {activeAlarm && (
        <AlarmOverlay
          mode={activeAlarm.mode}
          task={activeAlarm.task}
          challengeType={snapshot.strictMode.strictAlarm.challengeType}
          onCompleteTask={(taskId) => {
            void api.toggleTask(taskId).then(() => refresh());
          }}
          onDismiss={() => {
            soundEngine.stopAlarmLoop();
            if (activeAlarm.mode === 'strict_alarm' && !activeAlarm.isTest) {
              void safeRun(async () => {
                await api.updateStrictAlarm({ lastDismissedDate: formatDateKey(new Date()) });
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

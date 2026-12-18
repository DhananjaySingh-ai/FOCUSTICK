import { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Clock,
  Inbox,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  parseNaturalTaskInput,
  type Priority,
  type RecurrenceRule,
  type TaskItem,
  type TaskList,
} from '@focustick/core';

interface TasksViewProps {
  tasks: TaskItem[];
  lists: TaskList[];
  activeFilter: string;
  onCreateTask: (rawInput: string, listId: string) => Promise<void>;
  onToggleTask: (id: string) => Promise<void>;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onStartPomodoroForTask: (task: TaskItem) => void;
}

const PRIORITY_LABELS: Record<Priority, string> = {
  0: 'None',
  1: 'Low',
  2: 'Medium',
  3: 'High',
};

export function TasksView({
  tasks,
  lists,
  activeFilter,
  onCreateTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onStartPomodoroForTask,
}: TasksViewProps) {
  const [quickInput, setQuickInput] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  const parsedPreview = useMemo(
    () => (quickInput.trim() ? parseNaturalTaskInput(quickInput) : null),
    [quickInput]
  );

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayEnd = todayStart + 86_400_000;
    const weekEnd = todayStart + 7 * 86_400_000;

    return tasks.filter((t) => {
      if (activeFilter === 'completed') return t.completedAt !== null;
      if (t.completedAt !== null) return false;
      if (activeFilter === 'today') {
        if (!t.dueAt) return false;
        const due = new Date(t.dueAt).getTime();
        return due < todayEnd;
      }
      if (activeFilter === 'next7') {
        if (!t.dueAt) return false;
        const due = new Date(t.dueAt).getTime();
        return due < weekEnd;
      }
      if (activeFilter === 'all') return true;
      return t.listId === activeFilter;
    });
  }, [tasks, activeFilter]);

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? null;

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const targetListId = lists.some((l) => l.id === activeFilter) ? activeFilter : 'inbox';
    await onCreateTask(quickInput.trim(), targetListId);
    setQuickInput('');
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: selectedTask ? '1fr 360px' : '1fr', gap: 18, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
        <form onSubmit={handleQuickAdd} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
              <Sparkles
                size={15}
                color="#818cf8"
                style={{ position: 'absolute', left: 12, pointerEvents: 'none' }}
              />
              <input
                className="input"
                style={{ width: '100%', paddingLeft: 36 }}
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder='Add task with NLP: "Physics report tomorrow 5pm #study !high 45m daily *constant"'
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <Plus size={16} /> Add Task
            </button>
          </div>
          {parsedPreview && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingTop: 2 }}>
              <span className="chip accent">Title: {parsedPreview.title}</span>
              {parsedPreview.dueAt && (
                <span className="chip">
                  <Clock size={11} />
                  {new Date(parsedPreview.dueAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              )}
              {parsedPreview.priority > 0 && (
                <span
                  className={`chip ${
                    parsedPreview.priority === 3 ? 'urgent' : parsedPreview.priority === 2 ? 'medium' : 'low'
                  }`}
                >
                  {PRIORITY_LABELS[parsedPreview.priority]}
                </span>
              )}
              {parsedPreview.recurrence !== 'none' && (
                <span className="chip">
                  <Repeat size={11} /> {parsedPreview.recurrence}
                </span>
              )}
              <span className="chip">{parsedPreview.durationMinutes}m</span>
              {parsedPreview.constantReminder && (
                <span className="chip urgent">
                  <BellRing size={11} /> Constant
                </span>
              )}
              {parsedPreview.tags.map((tag) => (
                <span key={tag} className="chip">
                  <Tag size={11} /> #{tag}
                </span>
              ))}
            </div>
          )}
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredTasks.length === 0 ? (
            <div className="empty-state">
              <Inbox size={26} color="#64748b" />
              <strong style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>All clear in this view</strong>
              <span style={{ fontSize: '0.82rem' }}>
                Type a task above using natural language — dates, priorities, durations, and tags parse automatically.
              </span>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const completedSub = task.subtasks.filter((s) => s.done).length;
              const list = lists.find((l) => l.id === task.listId);
              const isSelected = selectedId === task.id;
              return (
                <div
                  key={task.id}
                  className={`card card-interactive ${isSelected ? 'card-selected' : ''}`}
                  onClick={() => setSelectedId(task.id)}
                  style={{
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: '13px 16px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
                    <button
                      type="button"
                      className={`task-check ${task.completedAt ? 'done' : task.priority > 0 ? `p${task.priority}` : ''}`}
                      style={{ marginTop: 2 }}
                      aria-label={task.completedAt ? 'Mark incomplete' : 'Mark complete'}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleTask(task.id);
                      }}
                    >
                      {task.completedAt && <Check size={12} strokeWidth={3} />}
                    </button>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: '0.92rem',
                          letterSpacing: '-0.01em',
                          textDecoration: task.completedAt ? 'line-through' : 'none',
                          color: task.completedAt ? 'var(--muted)' : 'var(--text)',
                        }}
                      >
                        {task.title}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {list && (
                          <span className="chip">
                            <span style={{ width: 6, height: 6, borderRadius: 99, background: list.color }} />
                            {list.name}
                          </span>
                        )}
                        {task.dueAt && (
                          <span className="chip">
                            <Clock size={11} />
                            {new Date(task.dueAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        {task.priority > 0 && (
                          <span
                            className={`chip ${
                              task.priority === 3 ? 'urgent' : task.priority === 2 ? 'medium' : 'low'
                            }`}
                          >
                            {PRIORITY_LABELS[task.priority]}
                          </span>
                        )}
                        {task.recurrence !== 'none' && (
                          <span className="chip">
                            <Repeat size={11} /> {task.recurrence}
                          </span>
                        )}
                        {task.constantReminder && (
                          <span className="chip urgent">
                            <BellRing size={11} /> Constant
                          </span>
                        )}
                        {task.subtasks.length > 0 && (
                          <span className="chip success">
                            {completedSub}/{task.subtasks.length} steps
                          </span>
                        )}
                        {task.tags.map((tag) => (
                          <span key={tag} className="chip">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-icon"
                      title="Start Pomodoro for this task"
                      aria-label="Start Pomodoro"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartPomodoroForTask(task);
                      }}
                    >
                      <Play size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-icon"
                      title="Delete task"
                      aria-label="Delete task"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (selectedId === task.id) setSelectedId(null);
                        void onDeleteTask(task.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {selectedTask && (
        <div
          className="card"
          style={{ display: 'flex', flexDirection: 'column', gap: 14, position: 'sticky', top: 0 }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 10,
              borderBottom: '1px solid var(--border)',
            }}
          >
            <span className="section-heading">Task Details</span>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close details"
              onClick={() => setSelectedId(null)}
            >
              <X size={16} />
            </button>
          </div>

          <label className="field-label">
            Title
            <input
              className="input"
              value={selectedTask.title}
              onChange={(e) => void onUpdateTask(selectedTask.id, { title: e.target.value })}
            />
          </label>

          <label className="field-label">
            Notes
            <textarea
              className="input"
              rows={3}
              placeholder="Add context, links, or details…"
              value={selectedTask.notes}
              onChange={(e) => void onUpdateTask(selectedTask.id, { notes: e.target.value })}
            />
          </label>

          <div className="grid-2" style={{ gap: 10 }}>
            <label className="field-label">
              Priority
              <select
                className="input"
                value={selectedTask.priority}
                onChange={(e) =>
                  void onUpdateTask(selectedTask.id, { priority: Number(e.target.value) as Priority })
                }
              >
                <option value={0}>None</option>
                <option value={1}>Low</option>
                <option value={2}>Medium</option>
                <option value={3}>High / Urgent</option>
              </select>
            </label>
            <label className="field-label">
              Repeat
              <select
                className="input"
                value={selectedTask.recurrence}
                onChange={(e) =>
                  void onUpdateTask(selectedTask.id, { recurrence: e.target.value as RecurrenceRule })
                }
              >
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
          </div>

          <div className="grid-2" style={{ gap: 10 }}>
            <label className="field-label">
              Duration (min)
              <input
                type="number"
                className="input"
                min={5}
                max={480}
                value={selectedTask.durationMinutes}
                onChange={(e) =>
                  void onUpdateTask(selectedTask.id, { durationMinutes: Number(e.target.value) || 30 })
                }
              />
            </label>
            <label className="field-label">
              List
              <select
                className="input"
                value={selectedTask.listId}
                onChange={(e) => void onUpdateTask(selectedTask.id, { listId: e.target.value })}
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={selectedTask.constantReminder}
              onChange={(e) =>
                void onUpdateTask(selectedTask.id, { constantReminder: e.target.checked })
              }
            />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>Constant Reminder</div>
              <div className="muted-text" style={{ fontSize: '0.75rem' }}>
                Persistent alarm until dismissed or completed
              </div>
            </div>
          </label>

          <label className="field-label">
            Location Reminder Tag
            <input
              className="input"
              placeholder="e.g. Office, Library, Home"
              value={selectedTask.locationReminder ?? ''}
              onChange={(e) =>
                void onUpdateTask(selectedTask.id, { locationReminder: e.target.value || null })
              }
            />
          </label>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="field-label">Checklist</span>
              {selectedTask.subtasks.length > 0 && (
                <span className="muted-text" style={{ fontSize: '0.74rem', fontVariantNumeric: 'tabular-nums' }}>
                  {selectedTask.subtasks.filter((s) => s.done).length}/{selectedTask.subtasks.length} done
                </span>
              )}
            </div>
            {selectedTask.subtasks.length > 0 && (
              <div className="progress-track" style={{ height: 5 }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${Math.round(
                      (selectedTask.subtasks.filter((s) => s.done).length / selectedTask.subtasks.length) * 100
                    )}%`,
                    background: 'var(--success)',
                  }}
                />
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {selectedTask.subtasks.map((sub) => (
                <label
                  key={sub.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 8px',
                    borderRadius: 7,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer',
                    fontSize: '0.84rem',
                  }}
                >
                  <input
                    type="checkbox"
                    style={{ accentColor: 'var(--success)' }}
                    checked={sub.done}
                    onChange={() => {
                      const next = selectedTask.subtasks.map((s) =>
                        s.id === sub.id ? { ...s, done: !s.done } : s
                      );
                      void onUpdateTask(selectedTask.id, { subtasks: next });
                    }}
                  />
                  <span
                    style={{
                      textDecoration: sub.done ? 'line-through' : 'none',
                      color: sub.done ? 'var(--muted)' : 'var(--text)',
                    }}
                  >
                    {sub.title}
                  </span>
                </label>
              ))}
              <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                <input
                  className="input"
                  style={{ flex: 1, padding: '7px 10px', fontSize: '0.82rem' }}
                  placeholder="Add subtask…"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (!newSubtaskTitle.trim()) return;
                    const next = [
                      ...selectedTask.subtasks,
                      { id: crypto.randomUUID(), title: newSubtaskTitle.trim(), done: false },
                    ];
                    void onUpdateTask(selectedTask.id, { subtasks: next });
                    setNewSubtaskTitle('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

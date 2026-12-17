import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Circle,
  Play,
  Plus,
  Repeat,
  Tag,
  Trash2,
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
    const targetListId =
      lists.some((l) => l.id === activeFilter) ? activeFilter : 'inbox';
    await onCreateTask(quickInput.trim(), targetListId);
    setQuickInput('');
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: selectedTask ? '1fr 340px' : '1fr', gap: 18 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <form onSubmit={handleQuickAdd} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              className="input"
              style={{ flex: 1 }}
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder='Quick Add (NLP): e.g. "Finish physics report tomorrow at 5pm #study !high 45m daily *constant"'
            />
            <button type="submit" className="btn btn-primary">
              <Plus size={16} /> Add Task
            </button>
          </div>
          {parsedPreview && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span className="chip">Title: {parsedPreview.title}</span>
              {parsedPreview.dueAt && (
                <span className="chip">
                  Due: {new Date(parsedPreview.dueAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              )}
              {parsedPreview.priority > 0 && (
                <span className={`chip ${parsedPreview.priority === 3 ? 'urgent' : parsedPreview.priority === 2 ? 'medium' : 'low'}`}>
                  Priority: {PRIORITY_LABELS[parsedPreview.priority]}
                </span>
              )}
              {parsedPreview.recurrence !== 'none' && (
                <span className="chip"><Repeat size={12} /> {parsedPreview.recurrence}</span>
              )}
              <span className="chip">{parsedPreview.durationMinutes}m</span>
              {parsedPreview.constantReminder && (
                <span className="chip urgent"><BellRing size={12} /> Constant Reminder</span>
              )}
              {parsedPreview.tags.map((tag) => (
                <span key={tag} className="chip"><Tag size={11} /> #{tag}</span>
              ))}
            </div>
          )}
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredTasks.length === 0 ? (
            <div className="card" style={{ color: 'var(--muted)', textAlign: 'center', padding: 32 }}>
              No tasks in this view yet. Use the smart bar above to add one!
            </div>
          ) : (
            filteredTasks.map((task) => {
              const completedSub = task.subtasks.filter((s) => s.done).length;
              return (
                <div
                  key={task.id}
                  className="card"
                  onClick={() => setSelectedId(task.id)}
                  style={{
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    borderColor: selectedId === task.id ? 'var(--accent)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleTask(task.id);
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: task.completedAt ? 'var(--success)' : 'var(--muted)' }}
                    >
                      {task.completedAt ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                    </button>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          textDecoration: task.completedAt ? 'line-through' : 'none',
                          color: task.completedAt ? 'var(--muted)' : 'var(--text)',
                        }}
                      >
                        {task.title}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {task.dueAt && (
                          <span className="chip">
                            {new Date(task.dueAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                        {task.priority > 0 && (
                          <span className={`chip ${task.priority === 3 ? 'urgent' : task.priority === 2 ? 'medium' : 'low'}`}>
                            {PRIORITY_LABELS[task.priority]}
                          </span>
                        )}
                        {task.recurrence !== 'none' && (
                          <span className="chip"><Repeat size={11} /> {task.recurrence}</span>
                        )}
                        {task.constantReminder && (
                          <span className="chip urgent"><BellRing size={11} /> Constant</span>
                        )}
                        {task.subtasks.length > 0 && (
                          <span className="chip">{completedSub}/{task.subtasks.length} steps</span>
                        )}
                        {task.tags.map((tag) => (
                          <span key={tag} className="chip">#{tag}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn"
                      title="Start Pomodoro for this task"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartPomodoroForTask(task);
                      }}
                    >
                      <Play size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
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
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, height: 'fit-content' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Task Details</strong>
            <button type="button" className="btn" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
          <input
            className="input"
            value={selectedTask.title}
            onChange={(e) => void onUpdateTask(selectedTask.id, { title: e.target.value })}
          />
          <textarea
            className="input"
            rows={3}
            placeholder="Notes..."
            value={selectedTask.notes}
            onChange={(e) => void onUpdateTask(selectedTask.id, { notes: e.target.value })}
          />
          <div className="grid-2">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
          <div className="grid-2">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={selectedTask.constantReminder}
              onChange={(e) =>
                void onUpdateTask(selectedTask.id, { constantReminder: e.target.checked })
              }
            />
            Constant Reminder (persistent alarm until dismissed)
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem' }}>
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
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 6 }}>
              Checklist / Subtasks
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {selectedTask.subtasks.map((sub) => (
                <label key={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={sub.done}
                    onChange={() => {
                      const next = selectedTask.subtasks.map((s) =>
                        s.id === sub.id ? { ...s, done: !s.done } : s
                      );
                      void onUpdateTask(selectedTask.id, { subtasks: next });
                    }}
                  />
                  <span style={{ textDecoration: sub.done ? 'line-through' : 'none' }}>
                    {sub.title}
                  </span>
                </label>
              ))}
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  style={{ flex: 1, padding: '6px 10px' }}
                  placeholder="Add subtask..."
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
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

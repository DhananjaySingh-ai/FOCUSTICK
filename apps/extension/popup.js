const API_BASE = 'http://127.0.0.1:47821';
const statusEl = document.getElementById('status');
const listEl = document.getElementById('taskList');

function renderTasks(tasks) {
  listEl.replaceChildren();
  if (!tasks.length) {
    const empty = document.createElement('li');
    empty.textContent = 'No active tasks';
    listEl.appendChild(empty);
    return;
  }
  for (const t of tasks) {
    const li = document.createElement('li');
    li.textContent = typeof t.title === 'string' ? t.title : 'Untitled Task';
    listEl.appendChild(li);
  }
}

async function loadTasks() {
  try {
    const res = await fetch(`${API_BASE}/api/snapshot`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const snap = await res.json();
    const active = (snap.tasks || []).filter((t) => !t.completedAt).slice(0, 6);
    renderTasks(active);
    statusEl.textContent = snap.strictMode?.active ? 'Strict Mode: ACTIVE' : 'Connected to FocusTick Desktop';
  } catch {
    statusEl.textContent = 'Start FocusTick Desktop to sync tasks & rules.';
  }
}

document.getElementById('taskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('taskInput');
  const rawInput = input.value.trim();
  if (!rawInput) return;
  try {
    const res = await fetch(`${API_BASE}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawInput }),
    });
    if (!res.ok) {
      statusEl.textContent = `Could not add task (HTTP ${res.status}).`;
      return;
    }
    input.value = '';
    await loadTasks();
  } catch {
    statusEl.textContent = 'FocusTick Desktop is offline — task not saved.';
  }
});

void loadTasks();

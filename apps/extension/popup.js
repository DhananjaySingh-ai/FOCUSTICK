const API_BASE = 'http://127.0.0.1:47821';
const statusEl = document.getElementById('status');
const listEl = document.getElementById('taskList');

async function loadTasks() {
  try {
    const res = await fetch(`${API_BASE}/api/snapshot`);
    const snap = await res.json();
    const active = (snap.tasks || []).filter((t) => !t.completedAt).slice(0, 6);
    listEl.innerHTML = active.map((t) => `<li>${t.title}</li>`).join('') || '<li>No active tasks</li>';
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
  await fetch(`${API_BASE}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawInput }),
  });
  input.value = '';
  await loadTasks();
});

void loadTasks();

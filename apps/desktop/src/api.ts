import type {
  AppSettings,
  BlockRule,
  FocusTickSnapshot,
  HabitItem,
  PomodoroSession,
  StrictModeState,
  TaskItem,
  TaskList,
} from '@focustick/core';

const API_BASE = 'http://127.0.0.1:47821';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSnapshot: () => request<FocusTickSnapshot>('/api/snapshot'),
  createList: (body: { name: string; color?: string; folderName?: string }) =>
    request<TaskList>('/api/lists', { method: 'POST', body: JSON.stringify(body) }),
  deleteList: (id: string) => request<{ ok: boolean }>(`/api/lists/${id}`, { method: 'DELETE' }),

  createTask: (body: Record<string, unknown>) =>
    request<TaskItem>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id: string, patch: Partial<TaskItem>) =>
    request<TaskItem>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  toggleTask: (id: string) =>
    request<{ task: TaskItem; nextOccurrence: TaskItem | null }>(`/api/tasks/${id}/toggle`, {
      method: 'POST',
    }),
  deleteTask: (id: string) => request<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  createHabit: (body: Partial<HabitItem> & { name: string }) =>
    request<HabitItem>('/api/habits', { method: 'POST', body: JSON.stringify(body) }),
  checkInHabit: (id: string, dateKey: string, delta = 1) =>
    request<HabitItem>(`/api/habits/${id}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ dateKey, delta }),
    }),
  deleteHabit: (id: string) => request<{ ok: boolean }>(`/api/habits/${id}`, { method: 'DELETE' }),

  startPomodoro: (body: Record<string, unknown>) =>
    request<PomodoroSession>('/api/pomodoro/start', { method: 'POST', body: JSON.stringify(body) }),
  completePomodoro: (id: string, completed = true) =>
    request<PomodoroSession>(`/api/pomodoro/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ completed }),
    }),

  createRule: (body: Omit<BlockRule, 'id' | 'createdAt'>) =>
    request<BlockRule>('/api/rules', { method: 'POST', body: JSON.stringify(body) }),
  updateRule: (id: string, patch: Partial<BlockRule>) =>
    request<BlockRule>(`/api/rules/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteRule: (id: string) => request<{ ok: boolean }>(`/api/rules/${id}`, { method: 'DELETE' }),

  enableStrictMode: (body: { lockType: StrictModeState['lockType']; durationMinutes?: number }) =>
    request<StrictModeState>('/api/strict-mode/enable', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  unlockStrictMode: (challengeCode?: string) =>
    request<{ ok: boolean; state: StrictModeState }>('/api/strict-mode/unlock', {
      method: 'POST',
      body: JSON.stringify({ challengeCode }),
    }),
  updateStrictAlarm: (patch: Partial<StrictModeState['strictAlarm']>) =>
    request<StrictModeState>('/api/strict-mode/alarm', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),

  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
};

declare global {
  interface Window {
    focusTickDesktop?: {
      listProcesses: () => Promise<Array<{ name: string; title: string }>>;
      syncHosts: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
      notify: (payload: { title: string; body: string; bringToFront?: boolean }) => Promise<boolean>;
    };
  }
}

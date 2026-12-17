import { contextBridge, ipcRenderer } from 'electron';

export interface FocusTickDesktopBridge {
  listProcesses: () => Promise<Array<{ name: string; title: string }>>;
  syncHosts: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
  notify: (payload: { title: string; body: string; bringToFront?: boolean }) => Promise<boolean>;
}

contextBridge.exposeInMainWorld('focusTickDesktop', {
  listProcesses: () => ipcRenderer.invoke('focustick:list-processes'),
  syncHosts: (enabled: boolean) => ipcRenderer.invoke('focustick:sync-hosts', enabled),
  notify: (payload: { title: string; body: string; bringToFront?: boolean }) =>
    ipcRenderer.invoke('focustick:notify', payload),
} satisfies FocusTickDesktopBridge);

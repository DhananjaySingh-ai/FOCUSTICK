import { app, BrowserWindow, ipcMain, Notification } from 'electron';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isStrictModeLocked } from '@focustick/core';
import { createFocusTickServer, FocusTickStore } from '@focustick/server';
import { syncWindowsHostsFile, WindowsBlockerService } from './windowsBlocker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 47821;

let mainWindow: BrowserWindow | null = null;
let store: FocusTickStore | null = null;
let httpServer: ReturnType<typeof createFocusTickServer> | null = null;
let blockerService: WindowsBlockerService | null = null;
let allowQuit = false;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0b1020',
    title: 'FocusTick — Tasks, Habits, Calendar & Blocker',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('close', (event) => {
    if (!allowQuit && store) {
      const snap = store.getSnapshot();
      if (isStrictModeLocked(snap.strictMode, new Date())) {
        event.preventDefault();
        new Notification({
          title: 'FocusTick Strict Mode Active',
          body: 'You cannot close FocusTick while Strict Mode is locked.',
        }).show();
      }
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  const dbPath = path.join(os.homedir(), '.focustick', 'focustick.sqlite');
  store = new FocusTickStore(dbPath);
  httpServer = createFocusTickServer(store);
  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`Embedded FocusTick API listening on http://127.0.0.1:${PORT}`);
  });

  blockerService = new WindowsBlockerService(store, (appName, reason) => {
    new Notification({
      title: `FocusTick blocked ${appName}`,
      body: reason,
    }).show();
  });
  blockerService.start(3000);

  ipcMain.handle('focustick:list-processes', async () => {
    return blockerService ? blockerService.listWindowedProcesses() : [];
  });

  ipcMain.handle('focustick:sync-hosts', async (_event, enabled: boolean) => {
    if (!store) return { ok: false, message: 'Store not initialized' };
    const snap = store.getSnapshot();
    store.updateSettings({ hostsBlockingEnabled: enabled });
    return syncWindowsHostsFile(snap.blockRules, enabled);
  });

  ipcMain.handle('focustick:notify', async (_event, payload: { title: string; body: string; bringToFront?: boolean }) => {
    new Notification({ title: payload.title, body: payload.body }).show();
    if (payload.bringToFront && mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    return true;
  });

  createWindow();
});

app.on('before-quit', () => {
  allowQuit = true;
  blockerService?.stop();
  httpServer?.close();
  store?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

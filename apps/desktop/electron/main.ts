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
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0b1020',
    title: 'FocusTick — Tasks, Habits, Calendar & Blocker',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const allowed =
      targetUrl.startsWith('file://') ||
      (Boolean(devUrl) && targetUrl.startsWith(devUrl!));
    if (!allowed) {
      event.preventDefault();
    }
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
  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    console.error(`[FocusTick Electron] HTTP server error (${err.code ?? 'UNKNOWN'}):`, err.message);
    if (err.code === 'EADDRINUSE') {
      new Notification({
        title: 'FocusTick Sync Port In Use',
        body: `Port ${PORT} is already in use. Close other FocusTick instances to enable local sync.`,
      }).show();
    }
  });
  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`Embedded FocusTick API listening on http://127.0.0.1:${PORT}`);
  });

  blockerService = new WindowsBlockerService(store, (appName, reason) => {
    new Notification({
      title: `FocusTick blocked ${appName}`,
      body: reason,
    }).show();
  });
  blockerService.start(5000);

  function isMainWindowSender(event: Electron.IpcMainInvokeEvent): boolean {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return event.senderFrame === mainWindow.webContents.mainFrame;
  }

  ipcMain.handle('focustick:list-processes', async (event) => {
    if (!isMainWindowSender(event)) return [];
    return blockerService ? blockerService.listWindowedProcesses() : [];
  });

  ipcMain.handle('focustick:sync-hosts', async (event, enabled: unknown) => {
    if (!isMainWindowSender(event)) {
      return { ok: false, message: 'Unauthorized IPC sender' };
    }
    if (!store) return { ok: false, message: 'Store not initialized' };
    if (typeof enabled !== 'boolean') return { ok: false, message: 'Invalid enabled flag' };
    const snap = store.getSnapshot();
    if (!enabled && isStrictModeLocked(snap.strictMode, new Date())) {
      return {
        ok: false,
        message: 'Strict Mode is active: cannot disable or clear Windows hosts blocking until unlocked.',
      };
    }
    const result = syncWindowsHostsFile(snap.blockRules, enabled);
    if (result.ok) {
      store.updateSettings({ hostsBlockingEnabled: enabled });
    }
    return result;
  });

  ipcMain.handle('focustick:notify', async (event, payload: unknown) => {
    if (!isMainWindowSender(event)) return false;
    if (!payload || typeof payload !== 'object') return false;
    const p = payload as { title?: unknown; body?: unknown; bringToFront?: unknown };
    const title = typeof p.title === 'string' ? p.title.slice(0, 120) : 'FocusTick';
    const body = typeof p.body === 'string' ? p.body.slice(0, 400) : '';
    new Notification({ title, body }).show();
    if (p.bringToFront === true && mainWindow) {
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

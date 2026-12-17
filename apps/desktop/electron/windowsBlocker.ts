import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import type { BlockRule } from '@focustick/core';
import type { FocusTickStore } from '@focustick/server';

const execFileAsync = promisify(execFile);

const HOSTS_PATH = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
const MARKER_START = '# >>> FOCUSTICK START';
const MARKER_END = '# <<< FOCUSTICK END';

export interface RunningProcessInfo {
  name: string;
  title: string;
}

const FOREGROUND_PS = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Fg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
$hwnd = [Win32Fg]::GetForegroundWindow()
$pidOut = 0
[Win32Fg]::GetWindowThreadProcessId($hwnd, [ref]$pidOut) | Out-Null
if ($pidOut -gt 0) {
  $p = Get-Process -Id $pidOut -ErrorAction SilentlyContinue
  if ($p) {
    @{ name = $p.ProcessName; title = $p.MainWindowTitle } | ConvertTo-Json -Compress
  }
}
`.trim();

const LIST_PROCESSES_PS = `
Get-Process | Where-Object { $_.MainWindowTitle -ne '' } |
  Select-Object @{Name='name';Expression={$_.ProcessName}}, @{Name='title';Expression={$_.MainWindowTitle}} |
  Sort-Object name -Unique |
  ConvertTo-Json -Compress
`.trim();

export class WindowsBlockerService {
  private store: FocusTickStore;
  private onBlocked: (appName: string, reason: string) => void;
  private timer: NodeJS.Timeout | null = null;
  private lastForegroundApp: string | null = null;

  constructor(store: FocusTickStore, onBlocked: (appName: string, reason: string) => void) {
    this.store = store;
    this.onBlocked = onBlocked;
  }

  start(intervalMs = 3000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick(intervalMs / 1000);
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async listWindowedProcesses(): Promise<RunningProcessInfo[]> {
    if (process.platform !== 'win32') return [];
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', LIST_PROCESSES_PS],
        { timeout: 4000 }
      );
      const trimmed = stdout.trim();
      if (!trimmed) return [];
      const parsed = JSON.parse(trimmed) as RunningProcessInfo | RunningProcessInfo[];
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  }

  private async getForegroundProcess(): Promise<RunningProcessInfo | null> {
    if (process.platform !== 'win32') return null;
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', FOREGROUND_PS],
        { timeout: 3000 }
      );
      const trimmed = stdout.trim();
      if (!trimmed) return null;
      return JSON.parse(trimmed) as RunningProcessInfo;
    } catch {
      return null;
    }
  }

  private async killProcess(processName: string): Promise<void> {
    if (process.platform !== 'win32') return;
    const safeName = processName.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName) return;
    try {
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', `Stop-Process -Name '${safeName}' -Force -ErrorAction SilentlyContinue`],
        { timeout: 3000 }
      );
    } catch {
      // Ignore failures on elevated/system processes
    }
  }

  private async tick(elapsedSeconds: number): Promise<void> {
    const snap = this.store.getSnapshot();
    const fg = await this.getForegroundProcess();
    if (!fg?.name) return;

    const lowerName = fg.name.toLowerCase();
    // Never kill FocusTick / Electron itself or critical Windows shell processes
    if (['electron', 'focustick', 'explorer', 'taskmgr', 'searchhost', 'shellexperiencehost'].includes(lowerName)) {
      this.lastForegroundApp = lowerName;
      return;
    }

    const isNewLaunch = this.lastForegroundApp !== lowerName;
    this.lastForegroundApp = lowerName;

    this.store.recordUsage({
      platform: 'windows',
      target: lowerName,
      displayName: fg.name,
      category: 'neutral',
      addSeconds: Math.round(elapsedSeconds),
      addLaunches: isNewLaunch ? 1 : 0,
    });

    if (!snap.settings.processBlockingEnabled) return;

    const result = this.store.evaluateTarget({
      platform: 'windows',
      target: lowerName,
      pageText: fg.title,
    });

    if (result.blocked) {
      await this.killProcess(fg.name);
      this.onBlocked(fg.name, result.reason ?? 'Blocked by FocusTick rule');
    }
  }
}

export function syncWindowsHostsFile(rules: BlockRule[], enabled: boolean): { ok: boolean; message: string } {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Hosts file blocking is only available on Windows.' };
  }
  try {
    const current = fs.readFileSync(HOSTS_PATH, 'utf8');
    const cleaned = current
      .replace(new RegExp(`${MARKER_START}[\\s\\S]*?${MARKER_END}\\r?\\n?`, 'g'), '')
      .trimEnd();

    if (!enabled) {
      fs.writeFileSync(HOSTS_PATH, `${cleaned}\r\n`, 'utf8');
      return { ok: true, message: 'Removed FocusTick hosts blocks.' };
    }

    const domains = new Set<string>();
    for (const rule of rules) {
      if (!rule.enabled || rule.type !== 'website' || rule.mode !== 'always') continue;
      for (const t of rule.targets) {
        const clean = t.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        if (!clean) continue;
        domains.add(clean);
        if (!clean.startsWith('www.')) domains.add(`www.${clean}`);
      }
    }

    if (domains.size === 0) {
      fs.writeFileSync(HOSTS_PATH, `${cleaned}\r\n`, 'utf8');
      return { ok: true, message: 'No "Always Block" website rules active; hosts file cleared.' };
    }

    const lines = [MARKER_START, ...Array.from(domains).map((d) => `127.0.0.1 ${d}`), MARKER_END];
    fs.writeFileSync(HOSTS_PATH, `${cleaned}\r\n\r\n${lines.join('\r\n')}\r\n`, 'utf8');
    return { ok: true, message: `Synced ${domains.size} host entries to Windows hosts file.` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Unable to edit hosts file (run FocusTick as Administrator for OS-level hosts blocking, or use the Chrome/Edge extension): ${msg}`,
    };
  }
}

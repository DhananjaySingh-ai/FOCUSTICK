import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { evaluateBlockRules, isValidHostname, normalizeTarget, type BlockRule } from '@focustick/core';
import type { FocusTickStore } from '@focustick/server';

const execFileAsync = promisify(execFile);

const HOSTS_PATH = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
const MARKER_START = '# >>> FOCUSTICK START';
const MARKER_END = '# <<< FOCUSTICK END';

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PROTECTED_PROCESSES = new Set([
  'electron',
  'focustick',
  'explorer',
  'taskmgr',
  'searchhost',
  'shellexperiencehost',
  'startmenuexperiencehost',
  'dwm',
  'csrss',
  'lsass',
  'winlogon',
  'wininit',
  'services',
  'svchost',
  'smss',
  'sihost',
  'system',
  'cmd',
  'powershell',
  'pwsh',
  'conhost',
  'windowsterminal',
  'code',
  'cursor',
  'devenv',
  'chrome',
  'msedge',
  'firefox',
  'brave',
]);

export interface RunningProcessInfo {
  name: string;
  title: string;
}

const PERSISTENT_FG_WORKER_PS = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Fg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $hwnd = [Win32Fg]::GetForegroundWindow()
    $pidOut = 0
    [Win32Fg]::GetWindowThreadProcessId($hwnd, [ref]$pidOut) | Out-Null
    if ($pidOut -gt 0) {
      $p = Get-Process -Id $pidOut -ErrorAction SilentlyContinue
      if ($p) {
        @{ name = $p.ProcessName; title = $p.MainWindowTitle } | ConvertTo-Json -Compress
        continue
      }
    }
    Write-Output "{}"
  } catch {
    Write-Output "{}"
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
  private lastTickMs: number = Date.now();
  private inFlight = false;
  private fgWorker: ChildProcessByStdio<Writable, Readable, null> | null = null;
  private fgBuffer = '';
  private pendingResolve: ((info: RunningProcessInfo | null) => void) | null = null;

  constructor(store: FocusTickStore, onBlocked: (appName: string, reason: string) => void) {
    this.store = store;
    this.onBlocked = onBlocked;
  }

  start(intervalMs = 5000): void {
    if (this.timer) return;
    this.lastTickMs = Date.now();
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.pendingResolve) {
      this.pendingResolve(null);
      this.pendingResolve = null;
    }
    if (this.fgWorker) {
      this.fgWorker.kill();
      this.fgWorker = null;
    }
    this.fgBuffer = '';
  }

  private ensureFgWorker(): ChildProcessByStdio<Writable, Readable, null> | null {
    if (process.platform !== 'win32') return null;
    if (this.fgWorker && !this.fgWorker.killed) return this.fgWorker;
    try {
      const worker = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', PERSISTENT_FG_WORKER_PS],
        { stdio: ['pipe', 'pipe', 'ignore'] }
      );
      this.fgBuffer = '';
      worker.stdout.setEncoding('utf8');
      worker.stdout.on('data', (chunk: string) => {
        this.fgBuffer += chunk;
        const idx = this.fgBuffer.indexOf('\n');
        if (idx === -1) return;
        const line = this.fgBuffer.slice(0, idx).trim();
        this.fgBuffer = this.fgBuffer.slice(idx + 1);
        const resolve = this.pendingResolve;
        this.pendingResolve = null;
        if (!resolve) return;
        try {
          const parsed = JSON.parse(line) as Partial<RunningProcessInfo>;
          resolve(parsed.name ? { name: String(parsed.name), title: String(parsed.title ?? '') } : null);
        } catch {
          resolve(null);
        }
      });
      worker.on('exit', () => {
        this.fgWorker = null;
        if (this.pendingResolve) {
          const resolve = this.pendingResolve;
          this.pendingResolve = null;
          resolve(null);
        }
      });
      this.fgWorker = worker;
      return worker;
    } catch {
      return null;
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

  private getForegroundProcess(): Promise<RunningProcessInfo | null> {
    const worker = this.ensureFgWorker();
    if (!worker || this.pendingResolve) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        if (this.pendingResolve) {
          this.pendingResolve = null;
          resolve(null);
        }
      }, 3000);
      this.pendingResolve = (info) => {
        clearTimeout(timeout);
        resolve(info);
      };
      try {
        worker.stdin.write('\n');
      } catch {
        clearTimeout(timeout);
        this.pendingResolve = null;
        resolve(null);
      }
    });
  }

  private async killProcess(processName: string): Promise<void> {
    if (process.platform !== 'win32') return;
    const safeName = processName.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName || PROTECTED_PROCESSES.has(safeName.toLowerCase())) return;
    try {
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Stop-Process -Name '${safeName}' -Force -ErrorAction SilentlyContinue`,
        ],
        { timeout: 3000 }
      );
    } catch {
      // Ignore failures on elevated/system processes
    }
  }

  private async tick(): Promise<void> {
    if (this.inFlight) return;
    this.inFlight = true;
    try {
      const nowMs = Date.now();
      const elapsedSeconds = Math.max(1, Math.min(30, Math.round((nowMs - this.lastTickMs) / 1000)));
      this.lastTickMs = nowMs;

      const fg = await this.getForegroundProcess();
      if (!fg?.name) return;

      const lowerName = fg.name.toLowerCase();
      if (PROTECTED_PROCESSES.has(lowerName)) {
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
        addSeconds: elapsedSeconds,
        addLaunches: isNewLaunch ? 1 : 0,
      });

      const snap = this.store.getSnapshot();
      if (!snap.settings.processBlockingEnabled) return;

      // Only evaluate app rules against desktop process names (prevents killing browsers/editors by window title)
      const appRules = snap.blockRules.filter((r) => r.enabled && r.type === 'app');
      const result = evaluateBlockRules(appRules, {
        now: new Date(),
        platform: 'windows',
        target: lowerName,
        pomodoroActive: this.store.isPomodoroActive() && snap.settings.blockDuringPomodoro,
        usageEntries: snap.usageEntries,
        tasks: snap.tasks,
      });

      if (result.blocked) {
        this.store.recordUsage({
          platform: 'windows',
          target: lowerName,
          category: 'distracting',
          addBlockedAttempts: 1,
        });
        await this.killProcess(fg.name);
        this.onBlocked(fg.name, result.reason ?? 'Blocked by FocusTick rule');
      }
    } finally {
      this.inFlight = false;
    }
  }
}

export function syncWindowsHostsFile(rules: BlockRule[], enabled: boolean): { ok: boolean; message: string } {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Hosts file blocking is only available on Windows.' };
  }
  try {
    const current = fs.readFileSync(HOSTS_PATH, 'utf8');
    const markerPattern = new RegExp(`${escapeRegExp(MARKER_START)}[\\s\\S]*?${escapeRegExp(MARKER_END)}\\r?\\n?`, 'g');
    const cleaned = current.replace(markerPattern, '').trimEnd();

    if (!enabled) {
      fs.writeFileSync(HOSTS_PATH, `${cleaned}\r\n`, 'utf8');
      return { ok: true, message: 'Removed FocusTick hosts blocks.' };
    }

    const domains = new Set<string>();
    const skipped: string[] = [];
    for (const rule of rules) {
      if (!rule.enabled || rule.type !== 'website' || rule.mode !== 'always') continue;
      for (const t of rule.targets) {
        if (/[\r\n\0]/.test(t)) {
          skipped.push(t);
          continue;
        }
        const host = normalizeTarget(t);
        if (!isValidHostname(host)) {
          skipped.push(t);
          continue;
        }
        domains.add(host);
        if (!host.startsWith('www.')) domains.add(`www.${host}`);
      }
    }

    if (domains.size === 0) {
      fs.writeFileSync(HOSTS_PATH, `${cleaned}\r\n`, 'utf8');
      return {
        ok: true,
        message: skipped.length > 0
          ? `No valid "Always Block" domains (skipped ${skipped.length} invalid entries).`
          : 'No "Always Block" website rules active; hosts file cleared.',
      };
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

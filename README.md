# FocusTick — Unified Task Manager, Calendar, Habit Tracker & Distraction Blocker

FocusTick unifies the complete feature set of **TickTick** and **Stay Focused: Site/App Blocker** into a single local-first system across **Windows**, **Browser (Chrome/Edge)**, and **Android**.

## Monorepo Layout

- `packages/core` — Shared TypeScript domain types, natural-language task parser, recurrence engine, habit streak calculator, Pomodoro state machine, and block-rule evaluation engine (schedules, daily limits, launch limits, goal-based unlocks, keyword/URL/Shorts matching, Strict Mode locks).
- `apps/server` — Local-first Node.js REST API + SQLite (`node:sqlite`) persistence server (`http://127.0.0.1:47821`) that syncs tasks, lists, habits, focus sessions, screen-time logs, and block rules across Desktop, Browser Extension, and Android.
- `apps/desktop` — Windows Electron + React + TypeScript desktop application with:
  - Full TickTick suite (Smart Lists, Folders, Tags, Priorities, Subtasks/Checklists, NLP task input, Day/Week/Month Calendar time-blocking, Habit Tracker with streak heatmap, Pomodoro timer + synthesized white noise, Constant Reminders).
  - Full Stay Focused suite (Windows process/app blocker, Windows `hosts` website blocker, foreground screen-time tracker, daily/launch/goal-based limits, Strict Mode lock + challenge unlock, Strict Alarm, analytics dashboard).
- `apps/extension` — Manifest V3 Chrome/Edge extension synced with FocusTick for URL/domain blocking, keyword & adult-content filtering, **YouTube Shorts / Instagram Reels / Facebook Reels** DOM & redirect blocking, and quick task capture.
- `apps/android` — Native Kotlin 2.0 + Jetpack Compose (Material 3, `minSdk 26`, `targetSdk 35`) Android app with the **Midnight Aurora** design system (System / Light / Dark / AMOLED + optional Material You dynamic color), adaptive icon, splash screen, and 3-page onboarding.
  - **Persistence & Architecture:** Room (`tasks`, `habits`, `habit_checkins`, `focus_sessions`, `block_rules`, `usage_logs`), DataStore Preferences, manual DI (`AppContainer`), and per-screen ViewModels exposing `StateFlow`.
  - **Tasks:** Natural-language parser mirroring `packages/core/src/nlp.ts` (e.g. `Study math !high 2h tomorrow`), Today / Upcoming / Completed groups, swipe to complete/delete, edit sheet with notes and subtasks, and two-way `updatedAt` sync with the desktop server.
  - **Habits:** Date-based streak calculation (resets on missed days), 7-day check-in strip, streak flame counter, and 30-day heatmap grid.
  - **Focus & Alarms:** Background `PomodoroService` foreground timer with ongoing notification controls (Pause/Resume/Stop) and process-death recovery, animated progress ring, daily session/minutes summary, and `AlarmManager.setAlarmClock` Strict Morning Alarm with `BOOT_COMPLETED` rescheduling and math-puzzle dismissal (`StrictAlarmActivity`). Requests `POST_NOTIFICATIONS` (Android 13+) and links to exact-alarm permission settings (Android 12+).
  - **Blocker & Privacy:** Prominent Privacy Disclosure before enabling Accessibility, Usage Access, or Device Admin; live 3-card permission status dashboard; today's screen-time bar chart; block rule CRUD (`WEBSITE`, `APP`, `KEYWORD` + `ALWAYS` / `POMODORO_ONLY` / `DAILY_LIMIT`); exact domain matching, 900ms debounce, YouTube Shorts / Instagram & Facebook Reels shields, and Strict Mode anti-tamper guard.
  - **Data Privacy:** All accessibility, URL, and app-usage inspection runs locally on-device and is never uploaded to external servers.
  - **Screenshots:** Add device screenshots under `docs/screenshots/android/` after on-device QA (Tasks, Habits Heatmap, Focus Ring, Blocker Dashboard, Strict Alarm).

## Quick Start (Windows + Extension)

```powershell
npm install
npm run test
npm run dev:desktop
```

## Android Sync (Loopback-Only by Default)

For security, the FocusTick server binds strictly to `127.0.0.1:47821` and validates loopback `Host` headers (`127.0.0.1` / `localhost`). It is **not** exposed to your LAN.

- **Real Android phone over USB (`adb reverse`):**
  ```powershell
  adb reverse tcp:47821 tcp:47821
  ```
  Then point the Android app's `syncServerUrl` to `http://127.0.0.1:47821`.
- **Wireless sync (recommended):** Use a private encrypted tunnel/VPN (e.g., Tailscale Serve) pointing at `http://127.0.0.1:47821` rather than opening the port to `0.0.0.0`.
- **Emulator note:** `10.0.2.2` is emulator-only and blocked by the server's loopback `Host` header check unless you forward via `adb reverse` or a tunnel.

## Strict Mode Design Note

- `strictMode.challengeCode` is **intentional typing friction** (displayed in the desktop UI so you must deliberately type the random 16-character code to unlock), **not a security secret**. For stronger self-control locks, use `timer` mode.

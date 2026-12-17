# FocusTick — Unified Task Manager, Calendar, Habit Tracker & Distraction Blocker

FocusTick unifies the complete feature set of **TickTick** and **Stay Focused: Site/App Blocker** into a single local-first system across **Windows**, **Browser (Chrome/Edge)**, and **Android**.

## Monorepo Layout

- `packages/core` — Shared TypeScript domain types, natural-language task parser, recurrence engine, habit streak calculator, Pomodoro state machine, and block-rule evaluation engine (schedules, daily limits, launch limits, goal-based unlocks, keyword/URL/Shorts matching, Strict Mode locks).
- `apps/server` — Local-first Node.js REST API + SQLite (`node:sqlite`) persistence server (`http://127.0.0.1:47821`) that syncs tasks, lists, habits, focus sessions, screen-time logs, and block rules across Desktop, Browser Extension, and Android.
- `apps/desktop` — Windows Electron + React + TypeScript desktop application with:
  - Full TickTick suite (Smart Lists, Folders, Tags, Priorities, Subtasks/Checklists, NLP task input, Day/Week/Month Calendar time-blocking, Habit Tracker with streak heatmap, Pomodoro timer + synthesized white noise, Constant Reminders).
  - Full Stay Focused suite (Windows process/app blocker, Windows `hosts` website blocker, foreground screen-time tracker, daily/launch/goal-based limits, Strict Mode lock + challenge unlock, Strict Alarm, analytics dashboard).
- `apps/extension` — Manifest V3 Chrome/Edge extension synced with FocusTick for URL/domain blocking, keyword & adult-content filtering, **YouTube Shorts / Instagram Reels / Facebook Reels** DOM & redirect blocking, and quick task capture.
- `apps/android` — Native Kotlin + Jetpack Compose Android project featuring `AccessibilityService` (app + Shorts/Reels + browser URL/keyword blocking), `UsageStatsManager` (usage/launch limits & goal unlocks), `DeviceAdminReceiver` (Strict Mode anti-uninstall & settings lock), `StrictAlarmActivity` (puzzle alarm), and TickTick-style Tasks/Calendar/Habits/Pomodoro synced with the server.

## Quick Start (Windows + Extension)

```powershell
npm install
npm run test
npm run dev:desktop
```

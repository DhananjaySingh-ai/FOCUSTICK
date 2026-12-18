# FocusTick — Official User Manual

**Unified Task Manager, Calendar, Habit Tracker, Focus Studio, Alarms & Distraction Blocker**

FocusTick is a **local-first, privacy-focused** productivity suite that combines the planning power of **TickTick** with the distraction protection of **Stay Focused** across **Windows Desktop**, **Chrome / Edge**, and **Android**. All your data lives on your own devices—no cloud account, no tracking, and no forced subscriptions.

> **Latest Release:** [`v1.0.3`](https://github.com/DhananjaySingh-ai/FOCUSTICK/releases/tag/v1.0.3) · **Platforms:** Windows (x64) · Chrome / Edge (MV3) · Android 8.0+ (API 26–35)

---

## Table of Contents

1. [Overview & Architecture](#1-overview--architecture)
2. [Installation & Quick Start](#2-installation--quick-start)
   - [Windows Desktop App](#windows-desktop-app)
   - [Chrome / Edge Browser Extension](#chrome--edge-browser-extension)
   - [Android App](#android-app)
3. [Windows Desktop User Guide](#3-windows-desktop-user-guide)
   - [Task Manager & Smart Lists](#task-manager--smart-lists)
   - [Natural-Language Task Syntax (NLP Cheat Sheet)](#natural-language-task-syntax-nlp-cheat-sheet)
   - [Calendar & Time Blocking](#calendar--time-blocking)
   - [Habit Tracker](#habit-tracker)
   - [Focus Studio (Pomodoro & Soundscapes)](#focus-studio-pomodoro--soundscapes)
   - [Alarms & Notifications](#alarms--notifications)
   - [Site, App & Shorts Blocker](#site-app--shorts-blocker)
   - [Strict Mode & Anti-Tamper Protection](#strict-mode--anti-tamper-protection)
   - [Screen Time & Analytics](#screen-time--analytics)
4. [Browser Extension User Guide](#4-browser-extension-user-guide)
5. [Android App User Guide](#5-android-app-user-guide)
   - [First-Launch Setup & Permissions](#first-launch-setup--permissions)
   - [Tasks, Habits, Focus & Strict Alarm](#tasks-habits-focus--strict-alarm)
   - [Blocker & Prominent Privacy Disclosure](#blocker--prominent-privacy-disclosure)
   - [Appearance & Settings](#appearance--settings)
6. [Cross-Device Sync & Security](#6-cross-device-sync--security)
7. [Privacy & Data Guarantee](#7-privacy--data-guarantee)
8. [Local REST API Reference](#8-local-rest-api-reference)
9. [Troubleshooting & FAQ](#9-troubleshooting--faq)
10. [Developer & Build Guide](#10-developer--build-guide)
11. [Repository Structure & Releases](#11-repository-structure--releases)

---

## 1. Overview & Architecture

FocusTick uses a single local-first sync server (`http://127.0.0.1:47821`) backed by SQLite so your tasks, habits, alarms, focus sessions, block rules, and usage insights stay synchronized across your desktop and browser—and optionally with your Android phone over USB or a private encrypted tunnel.

```mermaid
flowchart LR
    subgraph PC["Windows Computer (Loopback Only: 127.0.0.1)"]
        Desktop["FocusTick Desktop\n(Electron + React)"]
        Server["FocusTick API Server\n(Node.js + SQLite)"]
        Ext["Chrome / Edge Extension\n(Manifest V3)"]
        Desktop <-->|"HTTP JSON"| Server
        Ext <-->|"HTTP JSON"| Server
    end
    subgraph Phone["Android Device (Local-First Room DB)"]
        Android["FocusTick Android\n(Kotlin + Jetpack Compose)"]
    end
    Android -.->|"adb reverse tcp:47821\nor encrypted tunnel"| Server
```

### Key Highlights
- **TickTick-style Planning:** Natural-language task capture, smart lists, priorities, tags, subtasks, recurring tasks, Day/Week/Month calendar time blocking, and habit streak heatmaps.
- **Stay Focused-style Blocking:** Windows process & `hosts` file blocking, Chrome/Edge URL & keyword filtering, **YouTube Shorts / Instagram Reels / Facebook Reels** shields, Android `AccessibilityService` enforcement, daily/launch/goal limits, and **Strict Mode**.
- **Alarms & Notifications:** Recurring or one-shot alarms with synthesized audio tones, snooze, and optional **Math** or **Typing** dismissal challenges, plus Android `AlarmManager.setAlarmClock` with reboot persistence.
- **Privacy by Design:** Binds strictly to loopback (`127.0.0.1`) with `Host` header validation. No analytics, no telemetry, no external uploads.

---

## 2. Installation & Quick Start

Download the latest release assets from the [**GitHub Releases page**](https://github.com/DhananjaySingh-ai/FOCUSTICK/releases/latest).

### Windows Desktop App
Two builds are provided for 64-bit Windows (`x64`):

1. **Installer (Recommended):** Download `FocusTick-*-x64-Setup.exe`, run it, choose your installation folder, and launch **FocusTick** from the Start Menu or Desktop shortcut.
2. **Portable:** Download `FocusTick-*-x64-Portable.exe` and run it directly from any folder (no installation required).

> **Note for `hosts` file website blocking:** Modifying the Windows `hosts` file requires running FocusTick **as Administrator**. If you run without Administrator rights, FocusTick will safely keep the setting unchanged and report the error instead of saving an invalid state.

### Chrome / Edge Browser Extension
1. Download `FocusTick-Browser-Extension.zip` from Releases and extract it to a permanent folder (e.g., `C:\FocusTick-Extension`).
2. Open your browser's extension page:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
3. Enable **Developer mode** (toggle in the top-right corner for Chrome or left sidebar for Edge).
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Pin the **FocusTick** icon to your toolbar for quick task capture and blocker status.

### Android App
1. Download `FocusTick-Android.apk` from Releases onto your Android phone (Android **8.0 / API 26** or newer).
2. Open the APK file. If prompted, allow **Install unknown apps** for your browser or file manager.
3. Launch **FocusTick**, review the **3-page onboarding**, and tap **Get Started**.
4. When prompted on Android 13+, grant **Notifications** permission so the Pomodoro timer countdown and completion alerts work reliably.

---

## 3. Windows Desktop User Guide

The desktop app is organized into **7 views** in the left navigation bar:

| View | Purpose |
| :--- | :--- |
| **Tasks** | Smart lists, natural-language quick capture, priorities, tags, subtasks & reminders |
| **Calendar** | Time-block tasks across Day, Week, or Month views |
| **Habits** | Daily consistency tracking, streaks & 14-day heatmap |
| **Focus** | Pomodoro timer with ambient soundscapes (`rain`, `brown`, `forest`, `cafe`) |
| **Alarms** | Custom alarms, snooze, sound tones, dismissal challenges & notification toggles |
| **Blocker** | App/website/Shorts/keyword rules, Windows enforcement & Strict Mode |
| **Analytics** | Daily focus output, screen-time breakdown & blocked attempts |

### Task Manager & Smart Lists
- Use the **quick-add bar** at the top to capture tasks in plain English (see the [NLP Cheat Sheet](#natural-language-task-syntax-nlp-cheat-sheet) below).
- Organize tasks into custom **Lists** from the sidebar and filter by **Today**, upcoming dates, or completion status.
- Click any task to edit its **notes**, **due date**, **duration**, **priority**, **tags**, **recurrence**, **subtasks**, and **constant reminder** flag.

### Natural-Language Task Syntax (NLP Cheat Sheet)

Both Desktop and Android understand TickTick-style natural-language task input:

| Element | Examples | Result |
| :--- | :--- | :--- |
| **Priority** | `!high`, `!urgent`, `!!!` | Priority **High (3)** |
| | `!medium`, `!med`, `!!` | Priority **Medium (2)** |
| | `!low`, `!` | Priority **Low (1)** |
| **Date** | `today`, `tomorrow`, `tmr` | Sets due date accordingly |
| | `mon`, `friday`, `next tue` | Next matching weekday |
| | `2026-12-25` | Exact ISO date |
| **Time** | `at 9`, `6:30pm`, `14:00` | Sets due time (defaults to `09:00` if date only) |
| **Duration** | `30m`, `45min`, `1h`, `1.5h` | Sets task duration in minutes (default `30m`) |
| **Recurrence** | `daily`, `every day` | Repeats every day |
| | `weekdays`, `every weekday` | Repeats Monday–Friday |
| | `weekly`, `every week` | Repeats every week |
| | `monthly`, `every month` | Repeats every month |
| **Tags** | `#school`, `#deep-work` | Adds tag(s) *(Desktop)* |
| **Constant Reminder** | `*constant`, `!alarm` | Enables persistent alarm-style reminder |

**Example:**
```text
Finish math homework tomorrow at 6:30pm #school !high every weekday 45m
```
Creates: **"Finish math homework"** · Priority: High · Due: Tomorrow 18:30 · Duration: 45 min · Repeat: Weekdays · Tag: `school`.

### Calendar & Time Blocking
- Switch between **Day**, **Week**, and **Month** views to visualize scheduled tasks alongside their durations.
- Ideal for assigning specific hours to high-priority tasks before starting your workday.

### Habit Tracker
- Add daily, weekly, or custom-day habits with a configurable **target per day** (e.g., drink water `8` times/day).
- Click to check in and track both your **current streak** and **all-time best streak**, plus review consistency at a glance with the **heatmap**.
- If you miss a full day prior to today, the current streak resets automatically while preserving your longest streak record.

### Focus Studio (Pomodoro & Soundscapes)
- Select a task to focus on (optional) and set your **work** (default `25 min`) and **break** (default `5 min`) durations.
- Choose an optional synthesized ambient soundscape (`none`, `rain`, `brown`, `forest`, `cafe`) and adjust volume directly in-app.
- Completed sessions are logged automatically to **Analytics**. When **Block During Pomodoro** is enabled, all `pomodoro_only` block rules activate automatically for the duration of your session.

### Alarms & Notifications
Open the **Alarms** tab to manage alerts and reminders:
- **Custom Alarms:** Pick a label, time (`HH:mm`), active days (leave empty for one-shot), snooze duration, sound tone (`chime`, `bell`, `pulse`, `strict`), and dismissal challenge (`none`, `math`, or `typing`).
- **Notification Controls:** Toggle OS/in-app notifications, task reminders, habit reminders, and alarm audio independently.
- **Test Trigger:** Use the built-in test button to verify audio volume and overlay behavior before relying on an alarm.

### Site, App & Shorts Blocker
Create block rules tailored to your workflow:

| Rule Type | What It Blocks | Examples |
| :--- | :--- | :--- |
| `app` | Desktop process names / Android package names | `discord.exe`, `com.instagram.android` |
| `website` | Exact domain and its subdomains | `youtube.com`, `reddit.com` *(won't block `notyoutube.com`)* |
| `shorts_reels` | Short-form video feeds | YouTube Shorts, Instagram Reels, Facebook Reels |
| `keyword` | URL & visible page-text matches | `doomscroll`, `spoiler` |
| `adult_content` | Adult-content keyword filters | Custom filtered terms |

| Enforcement Mode | Behavior |
| :--- | :--- |
| `always` | Always blocked whenever the rule is enabled |
| `pomodoro_only` | Blocked only while a Pomodoro focus session is running |
| `schedule` | Blocked during configured days and `HH:mm` window (supports overnight windows like `22:00`–`06:00`) |
| `daily_limit` | Blocked after exceeding `dailyLimitMinutes` for the day |
| `launch_limit` | Blocked after exceeding `launchLimitCount` app opens per day |
| `goal_based` | Unlocks reward time after completing required productive minutes or tasks |

### Strict Mode & Anti-Tamper Protection
Strict Mode prevents you from disabling FocusTick rules impulsively:
- **Timer Lock:** Locks Strict Mode until a chosen expiration date/time. While active, the server rejects any attempt to shorten the duration, switch lock types, or disable strict rules (`HTTP 423`).
- **Challenge Lock:** Requires deliberately typing a randomly generated 16-character confirmation code to unlock.
  > **Design Note:** `strictMode.challengeCode` is **intentional typing friction** displayed in the desktop UI—it is **not** a cryptographic security secret. For stronger self-control locks, use **Timer** mode.
- **Prevent Uninstall:** Guard flag paired with Android Device Admin and Settings anti-tamper checks.

### Screen Time & Analytics
- Tracks active time, launch counts, and blocked attempts per app/domain across platforms.
- Categorizes targets as `productive`, `neutral`, or `distracting` so you can monitor deep-work momentum alongside distraction resistance.

---

## 4. Browser Extension User Guide

Once loaded in Chrome or Edge, the FocusTick extension automatically syncs with your local desktop server (`http://127.0.0.1:47821`):
- **Site & Keyword Blocking:** Redirects blocked domains and keyword matches to a clean FocusTick block page (safely rendered without injecting raw URL parameters as HTML).
- **Shorts & Reels Shield:** Detects and blocks **YouTube Shorts**, **Instagram Reels**, and **Facebook Reels** using DOM inspection and redirect rules.
- **Quick Capture:** Click the FocusTick toolbar icon to add a task straight to your desktop inbox without switching windows.
- **Offline Behavior:** If FocusTick Desktop is closed, the extension continues enforcing its cached rules from browser storage and resumes syncing automatically when the server returns.

---

## 5. Android App User Guide

FocusTick Android is built with **Kotlin 2.0**, **Jetpack Compose**, **Material 3**, **Room**, and **DataStore Preferences** in the **Midnight Aurora** design system.

### First-Launch Setup & Permissions
1. Complete the **3-page onboarding** introducing Tasks, Focus Timer, and Distraction Shield.
2. **Notifications (Android 13+):** Required for the foreground Pomodoro timer countdown and completion notification.
3. **Alarms & Reminders (Android 12+):** If revoked, open **Focus → Strict Morning Alarm** and tap **Allow Exact Alarms** so scheduled alarms ring on time.

### Tasks, Habits, Focus & Strict Alarm
- **Tasks:** Grouped into **Today**, **Upcoming**, and **Completed**. Swipe to complete or delete, tap **+** for natural-language quick capture, or tap any task to edit notes and subtasks. Pull/tap **Sync** when connected to your desktop server.
- **Habits:** Check in with haptic feedback, view your **7-day strip** dots, track your **flame streak counter**, and visualize consistency with the **30-day heatmap**.
- **Focus Studio:** Animated circular progress ring with `15m` / `25m` / `45m` presets. Runs inside a **foreground service** (`PomodoroService`) with ongoing notification **Pause / Resume / Stop** buttons and survives app swipes / process death.
- **Strict Morning Alarm:** Uses `AlarmManager.setAlarmClock` and reschedules automatically after device reboot (`BOOT_COMPLETED`). Opens full-screen (`StrictAlarmActivity`) over the lock screen and requires solving a math puzzle (`a × b + 11`) to silence. Back navigation is blocked until solved.

### Blocker & Prominent Privacy Disclosure
When you open the **Blocker** tab for the first time, FocusTick displays a **Prominent Privacy Disclosure** explaining exactly why optional permissions are requested before sending you to Android Settings:

| Permission | Status Dot | Why It's Used |
| :--- | :---: | :--- |
| **Accessibility Service** | Green / Coral | Detects distracting apps, YouTube Shorts, Instagram/Facebook Reels, browser URLs, and Strict Mode Settings tampering. |
| **Usage Access** | Green / Coral | Reads per-app daily usage and launch counts for the screen-time chart and limits. |
| **Device Admin** | Green / Coral | Prevents uninstalling FocusTick while Strict Mode is locked. |

Status dots refresh **automatically** every time you return from Android Settings.
- **Usage Chart:** View today's top 5 apps as a visual bar chart.
- **Block Rules:** Tap **+** to add `WEBSITE`, `APP`, or `KEYWORD` rules (`ALWAYS`, `POMODORO_ONLY`, or `DAILY_LIMIT`). Toggle rules on/off or delete unlocked rules anytime.
- **Block Overlay:** When a rule triggers, FocusTick shows a calm Midnight Aurora guard screen with direct buttons to **Start Focus Session** or **Return to Tasks**.

### Appearance & Settings
In the **Settings** tab you can configure:
- **Theme:** `System`, `Light`, `Dark` (Midnight Aurora default), or `AMOLED` (pure black), plus optional **Material You dynamic color** on Android 12+.
- **Pomodoro Presets:** Quick-select `15/5`, `25/5`, or `45/15` min focus/break cycles.
- **Desktop Sync Server URL:** Editable endpoint (default `http://127.0.0.1:47821`) with in-app `adb reverse` instructions.
- **Privacy & Onboarding:** Re-read the **Privacy Disclosure** or **Replay Onboarding** at any time.

---

## 6. Cross-Device Sync & Security

For security, the FocusTick API server binds **strictly to loopback (`127.0.0.1:47821`)** and rejects any request whose `Host` header is not `127.0.0.1:<port>` or `localhost:<port>` (`HTTP 403`). It is **never exposed to your local Wi-Fi/LAN by default**.

### Connecting a Real Android Phone over USB (`adb reverse`)
1. Enable **USB Debugging** on your Android phone and connect it to your Windows PC via USB.
2. On your PC, run:
   ```powershell
   adb reverse tcp:47821 tcp:47821
   ```
3. In the FocusTick Android app, keep **Settings → Desktop Sync Server URL** set to:
   ```text
   http://127.0.0.1:47821
   ```
4. Tap **Sync** on the Tasks screen. Changes sync **two-way** using `updatedAt` timestamps.

### Wireless Sync (Recommended Option)
Instead of exposing port `47821` directly on `0.0.0.0`, use a private encrypted mesh VPN/tunnel (such as **Tailscale Serve** forwarding to `http://127.0.0.1:47821`).

> **Emulator note:** `10.0.2.2` is emulator-only and is blocked by the server's loopback `Host` header protection unless you forward with `adb reverse` or a private tunnel.

---

## 7. Privacy & Data Guarantee

- **100% Local-First:** FocusTick does not operate any cloud database, user accounts, or analytics servers.
- **Desktop Data Location:** Stored in `~/.focustick/focustick.sqlite` (override with `FOCUSTICK_DB`).
- **Android Data Location:** Stored privately inside the app's sandboxed **Room** database and **DataStore** (`android:allowBackup="false"` prevents unintended cloud backups).
- **Accessibility & Browser Data:** Window view IDs, browser address bars, and app usage counts are inspected **solely in memory on your device** to evaluate your block rules and are never uploaded anywhere.

---

## 8. Local REST API Reference

Base URL: `http://127.0.0.1:47821` (configurable via `FOCUSTICK_PORT`, `FOCUSTICK_HOST`, `FOCUSTICK_DB`).

| Domain | Endpoints |
| :--- | :--- |
| **Health & Sync** | `GET /api/health` · `GET /api/extension/status` · `GET /api/snapshot` |
| **Lists** | `POST /api/lists` · `DELETE /api/lists/:id` |
| **Tasks** | `POST /api/tasks` · `PATCH /api/tasks/:id` · `POST /api/tasks/:id/toggle` · `DELETE /api/tasks/:id` |
| **Habits** | `POST /api/habits` · `POST /api/habits/:id/checkin` · `DELETE /api/habits/:id` |
| **Alarms** | `POST /api/alarms` · `PATCH /api/alarms/:id` · `POST /api/alarms/:id/snooze` · `POST /api/alarms/:id/dismiss` · `DELETE /api/alarms/:id` |
| **Pomodoro** | `POST /api/pomodoro/start` · `POST /api/pomodoro/:id/complete` |
| **Blocker & Strict** | `POST /api/rules` · `PATCH /api/rules/:id` · `DELETE /api/rules/:id` · `POST /api/blocker/evaluate` · `POST /api/strict-mode/enable` · `POST /api/strict-mode/unlock` · `POST /api/strict-mode/alarm` |
| **Usage & Settings** | `POST /api/usage/record` · `PATCH /api/settings` |

---

## 9. Troubleshooting & FAQ

**Q: Windows `hosts` blocking fails or won't stay enabled.**
> Close FocusTick and relaunch it using **Run as Administrator**. Windows requires elevated privileges to edit `C:\Windows\System32\drivers\etc\hosts`.

**Q: My Android Accessibility / Usage / Device Admin dot is still coral.**
> Tap the card to open Android Settings, toggle the permission **On**, then switch back to FocusTick. The status dot updates automatically when the screen resumes.

**Q: My Strict Morning Alarm didn't ring on Android 12+.**
> Open **Focus → Strict Morning Alarm** and check for the **Allow Exact Alarms** button. Also ensure FocusTick is excluded from aggressive vendor battery optimization on your phone.

**Q: Android sync says "Desktop offline".**
> Make sure FocusTick Desktop is running on your PC, your USB cable is connected, and you ran `adb reverse tcp:47821 tcp:47821` (note that `adb reverse` must be re-run after reconnecting USB or rebooting).

**Q: Can I disable Strict Mode early if I locked it with a timer?**
> No—by design, Timer Mode rejects shortening or unlocking requests (`HTTP 423`) until `lockedUntil` passes.

**Q: Does blocking `youtube.com` also block `notyoutube.com`?**
> No. Both Desktop/Extension and Android use **exact host/domain matching** (`host == target || host.endsWith("." + target)`), so `m.youtube.com` and `www.youtube.com` are blocked while unrelated domains are untouched.

**Q: I blocked myself from Settings during Strict Mode—how do I uninstall later?**
> Wait until the Strict Mode timer expires (or unlock using your challenge code if in Challenge mode). Then disable **Device Admin** inside Android Settings and uninstall normally.

---

## 10. Developer & Build Guide

### Prerequisites
- **Node.js 22+** (or 24) for `node:sqlite`
- **JDK 17** + **Android SDK 35** (for building `apps/android` locally)

### Common Commands
```powershell
# Install workspace dependencies
npm install

# Run all TypeScript unit, integration & security tests
npm test

# Typecheck core, server & desktop
npm run typecheck

# Start desktop dev environment
npm run dev:desktop

# Run server with an isolated test database
$env:FOCUSTICK_DB="C:\temp\focustick-test.sqlite"
$env:FOCUSTICK_PORT="47899"
npm run dev:server

# Package Windows EXE (Installer + Portable)
npm run pack:win --workspace=apps/desktop
```

### Android Gradle Commands
```bash
cd apps/android
./gradlew testDebugUnitTest lintDebug assembleDebug assembleDebugAndroidTest
```

### Signed Release Builds (CI Secrets)
The release workflow (`.github/workflows/release.yml`) automatically produces a **signed release APK + AAB** (with R8 minification & resource shrinking) when the following GitHub Actions secrets are configured; otherwise, it falls back cleanly to building a debug APK:
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded `.jks` keystore file
- `ANDROID_KEYSTORE_PASSWORD` — Keystore password
- `ANDROID_KEY_ALIAS` — Signing key alias
- `ANDROID_KEY_PASSWORD` — Signing key password

---

## 11. Repository Structure & Releases

```text
FOCUSTICK/
├── packages/core/       # Shared TypeScript domain types, NLP, streaks, alarms & blocker engine
├── apps/server/         # Loopback Node.js REST API + SQLite persistence server
├── apps/desktop/        # Windows Electron + React + Vite desktop application
├── apps/extension/      # Chrome & Edge Manifest V3 extension
├── apps/android/        # Native Kotlin 2.0 + Jetpack Compose Android app (Room + DataStore)
└── .github/workflows/   # CI (Node 22/24, security audit, Android tests & lint) & Release pipeline
```

### Recent Releases
- **`v1.0.3`** — 4-phase Android upgrade (Midnight Aurora theme, Room + DataStore, `PomodoroService`, `AlarmManager` Strict Alarm, live permission dashboard, prominent privacy disclosure, unit & Compose UI tests, R8/signing config).
- **`v1.0.2`** — Security hardening, desktop Midnight UI redesign, Alarms & Notifications feature, and Electron 45 upgrade (`0` runtime audit vulnerabilities).
- **`v1.0.1`** — Security audit fixes, Strict Mode enforcement, `Host` header validation, and CI pipeline.

---

*Built with privacy and focus first. For issues or feature requests, open an issue in the GitHub repository.*

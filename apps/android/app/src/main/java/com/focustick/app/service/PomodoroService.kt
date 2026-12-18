package com.focustick.app.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.focustick.app.FocusTickApp
import com.focustick.app.R
import com.focustick.app.ui.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class PomodoroTimerState(
    val sessionId: String? = null,
    val running: Boolean = false,
    val paused: Boolean = false,
    val totalSeconds: Int = 25 * 60,
    val remainingSeconds: Int = 25 * 60,
    val endEpochMs: Long = 0L
)

object PomodoroStateHolder {
    private val _state = MutableStateFlow(PomodoroTimerState())
    val state: StateFlow<PomodoroTimerState> = _state.asStateFlow()

    fun update(next: PomodoroTimerState) {
        _state.value = next
        FocusRuntimeState.updatePomodoroActive(next.running)
    }
}

class PomodoroService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var tickJob: Job? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        when (intent?.action) {
            ACTION_START -> {
                val mins = intent.getIntExtra(EXTRA_MINUTES, 25).coerceIn(1, 180)
                val breakMins = intent.getIntExtra(EXTRA_BREAK_MINUTES, 5).coerceIn(1, 60)
                val totalSec = mins * 60
                val endMs = System.currentTimeMillis() + totalSec * 1000L
                val sessionId = intent.getStringExtra(EXTRA_SESSION_ID) ?: ""
                prefs.edit()
                    .putString("session_id", sessionId)
                    .putInt("total_sec", totalSec)
                    .putInt("break_min", breakMins)
                    .putLong("end_ms", endMs)
                    .putBoolean("paused", false)
                    .putInt("remaining_sec", totalSec)
                    .apply()
                startForegroundWithNotification(totalSec, paused = false)
                PomodoroStateHolder.update(
                    PomodoroTimerState(sessionId, running = true, paused = false, totalSec, totalSec, endMs)
                )
                beginTicker()
            }
            ACTION_PAUSE -> {
                val cur = PomodoroStateHolder.state.value
                if (cur.running && !cur.paused) {
                    tickJob?.cancel()
                    prefs.edit()
                        .putBoolean("paused", true)
                        .putInt("remaining_sec", cur.remainingSeconds)
                        .apply()
                    PomodoroStateHolder.update(cur.copy(paused = true, endEpochMs = 0L))
                    updateNotification(cur.remainingSeconds, paused = true)
                }
            }
            ACTION_RESUME -> {
                val cur = PomodoroStateHolder.state.value
                if (cur.running && cur.paused) {
                    val endMs = System.currentTimeMillis() + cur.remainingSeconds * 1000L
                    prefs.edit().putBoolean("paused", false).putLong("end_ms", endMs).apply()
                    PomodoroStateHolder.update(cur.copy(paused = false, endEpochMs = endMs))
                    updateNotification(cur.remainingSeconds, paused = false)
                    beginTicker()
                }
            }
            ACTION_STOP -> {
                finishAndStop(completed = false)
            }
            else -> {
                // Process death recovery
                val sessionId = prefs.getString("session_id", null)
                val totalSec = prefs.getInt("total_sec", 0)
                val paused = prefs.getBoolean("paused", false)
                val endMs = prefs.getLong("end_ms", 0L)
                val remSec = if (paused) {
                    prefs.getInt("remaining_sec", 0)
                } else {
                    ((endMs - System.currentTimeMillis()) / 1000L).toInt().coerceAtLeast(0)
                }
                if (sessionId != null && totalSec > 0 && (paused || remSec > 0)) {
                    startForegroundWithNotification(remSec, paused)
                    PomodoroStateHolder.update(
                        PomodoroTimerState(sessionId, running = true, paused = paused, totalSec, remSec, endMs)
                    )
                    if (!paused) beginTicker()
                } else {
                    stopSelf()
                }
            }
        }
        return START_STICKY
    }

    private fun beginTicker() {
        tickJob?.cancel()
        tickJob = scope.launch {
            while (true) {
                val cur = PomodoroStateHolder.state.value
                if (!cur.running || cur.paused) break
                val rem = ((cur.endEpochMs - System.currentTimeMillis()) / 1000L).toInt().coerceAtLeast(0)
                PomodoroStateHolder.update(cur.copy(remainingSeconds = rem))
                updateNotification(rem, paused = false)
                if (rem <= 0) {
                    finishAndStop(completed = true)
                    break
                }
                delay(1000L)
            }
        }
    }

    private fun finishAndStop(completed: Boolean) {
        tickJob?.cancel()
        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val sessionId = prefs.getString("session_id", null)
        prefs.edit().clear().apply()
        PomodoroStateHolder.update(PomodoroTimerState())
        if (!sessionId.isNullOrBlank()) {
            val app = application as? FocusTickApp
            scope.launch(Dispatchers.IO) {
                app?.container?.focusRepository?.finishSession(sessionId, completed)
            }
        }
        if (completed && canPostNotifications()) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val doneNotif = NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(getString(R.string.focus_done_title))
                .setContentText(getString(R.string.focus_done_body))
                .setAutoCancel(true)
                .build()
            nm.notify(NOTIF_DONE_ID, doneNotif)
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun canPostNotifications(): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun startForegroundWithNotification(remainingSeconds: Int, paused: Boolean) {
        val notif = buildNotification(remainingSeconds, paused)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun updateNotification(remainingSeconds: Int, paused: Boolean) {
        if (!canPostNotifications()) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIF_ID, buildNotification(remainingSeconds, paused))
    }

    private fun buildNotification(remainingSeconds: Int, paused: Boolean): Notification {
        val mins = remainingSeconds / 60
        val secs = remainingSeconds % 60
        val openIntent = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val toggleAction = if (paused) ACTION_RESUME else ACTION_PAUSE
        val toggleLabel = if (paused) getString(R.string.action_resume) else getString(R.string.action_pause)
        val toggleIntent = PendingIntent.getService(
            this, 1, Intent(this, PomodoroService::class.java).setAction(toggleAction),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 2, Intent(this, PomodoroService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(
                if (paused) getString(R.string.focus_notif_paused) else getString(R.string.focus_notif_running)
            )
            .setContentText(String.format(java.util.Locale.US, "%02d:%02d", mins, secs))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openIntent)
            .addAction(0, toggleLabel, toggleIntent)
            .addAction(0, getString(R.string.action_stop), stopIntent)
            .build()
    }

    private fun createChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.focus_channel_name),
            NotificationManager.IMPORTANCE_LOW
        )
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(channel)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        tickJob?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    companion object {
        const val PREFS = "focustick_pomodoro"
        const val CHANNEL_ID = "focustick_pomodoro_channel"
        const val NOTIF_ID = 1001
        const val NOTIF_DONE_ID = 1002
        const val ACTION_START = "com.focustick.app.POMODORO_START"
        const val ACTION_PAUSE = "com.focustick.app.POMODORO_PAUSE"
        const val ACTION_RESUME = "com.focustick.app.POMODORO_RESUME"
        const val ACTION_STOP = "com.focustick.app.POMODORO_STOP"
        const val EXTRA_MINUTES = "extra_minutes"
        const val EXTRA_BREAK_MINUTES = "extra_break_minutes"
        const val EXTRA_SESSION_ID = "extra_session_id"
    }
}

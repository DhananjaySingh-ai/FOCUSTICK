package com.focustick.app.ui.screens.focus

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.data.repository.FocusRepository
import com.focustick.app.service.PomodoroService
import com.focustick.app.service.PomodoroStateHolder
import com.focustick.app.service.PomodoroTimerState
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

data class FocusUiState(
    val timer: PomodoroTimerState = PomodoroTimerState(),
    val workMinutes: Int = 25,
    val breakMinutes: Int = 5,
    val sessionsToday: Int = 0,
    val minutesToday: Int = 0
)

class FocusViewModel(
    private val focusRepository: FocusRepository,
    private val settingsDataStore: SettingsDataStore
) : ViewModel() {
    val uiState: StateFlow<FocusUiState> = combine(
        focusRepository.sessions,
        settingsDataStore.settings,
        PomodoroStateHolder.state
    ) { sessions, settings, timer ->
        val today = LocalDate.now()
        val zone = ZoneId.systemDefault()
        val completedToday = sessions.filter {
            it.completed && Instant.ofEpochMilli(it.startedAt).atZone(zone).toLocalDate() == today
        }
        FocusUiState(
            timer = timer,
            workMinutes = settings.pomodoroWorkMinutes,
            breakMinutes = settings.pomodoroBreakMinutes,
            sessionsToday = completedToday.size,
            minutesToday = completedToday.sumOf { it.workMinutes }
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), FocusUiState())

    fun startSession(context: Context, minutes: Int = uiState.value.workMinutes) {
        viewModelScope.launch {
            val session = focusRepository.startSession(minutes, uiState.value.breakMinutes)
            val intent = Intent(context, PomodoroService::class.java).apply {
                action = PomodoroService.ACTION_START
                putExtra(PomodoroService.EXTRA_MINUTES, minutes)
                putExtra(PomodoroService.EXTRA_BREAK_MINUTES, uiState.value.breakMinutes)
                putExtra(PomodoroService.EXTRA_SESSION_ID, session.id)
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    fun togglePause(context: Context) {
        val timer = uiState.value.timer
        if (!timer.running) return
        val action = if (timer.paused) PomodoroService.ACTION_RESUME else PomodoroService.ACTION_PAUSE
        context.startService(Intent(context, PomodoroService::class.java).setAction(action))
    }

    fun stopSession(context: Context) {
        context.startService(Intent(context, PomodoroService::class.java).setAction(PomodoroService.ACTION_STOP))
    }

    fun setPresetMinutes(workMinutes: Int) {
        viewModelScope.launch {
            settingsDataStore.setPomodoroDurations(workMinutes, uiState.value.breakMinutes)
        }
    }

    companion object {
        fun factory(
            focusRepository: FocusRepository,
            settingsDataStore: SettingsDataStore
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return FocusViewModel(focusRepository, settingsDataStore) as T
            }
        }
    }
}

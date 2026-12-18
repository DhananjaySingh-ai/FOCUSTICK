package com.focustick.app.ui.screens.focus

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.data.repository.FocusRepository
import com.focustick.app.domain.FocusSession
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

data class FocusUiState(
    val activeSession: FocusSession? = null,
    val workMinutes: Int = 25,
    val breakMinutes: Int = 5,
    val sessionsToday: Int = 0,
    val minutesToday: Int = 0
)

class FocusViewModel(
    private val focusRepository: FocusRepository,
    settingsDataStore: SettingsDataStore
) : ViewModel() {
    val uiState: StateFlow<FocusUiState> = combine(
        focusRepository.sessions,
        settingsDataStore.settings
    ) { sessions, settings ->
        val today = LocalDate.now()
        val zone = ZoneId.systemDefault()
        val completedToday = sessions.filter {
            it.completed && Instant.ofEpochMilli(it.startedAt).atZone(zone).toLocalDate() == today
        }
        FocusUiState(
            activeSession = sessions.firstOrNull { it.endedAt == null },
            workMinutes = settings.pomodoroWorkMinutes,
            breakMinutes = settings.pomodoroBreakMinutes,
            sessionsToday = completedToday.size,
            minutesToday = completedToday.sumOf { it.workMinutes }
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), FocusUiState())

    fun startOrStop() {
        viewModelScope.launch {
            val active = uiState.value.activeSession
            if (active == null) {
                focusRepository.startSession(uiState.value.workMinutes, uiState.value.breakMinutes)
            } else {
                focusRepository.finishSession(active.id, completed = true)
            }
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

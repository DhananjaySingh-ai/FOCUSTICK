package com.focustick.app.ui.screens.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.domain.AppSettings
import com.focustick.app.domain.ThemeMode
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class SettingsViewModel(private val settingsDataStore: SettingsDataStore) : ViewModel() {
    val settings: StateFlow<AppSettings> = settingsDataStore.settings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AppSettings())

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch { settingsDataStore.setThemeMode(mode) }
    }

    fun setDynamicColor(enabled: Boolean) {
        viewModelScope.launch { settingsDataStore.setDynamicColor(enabled) }
    }

    fun setSyncServerUrl(url: String) {
        viewModelScope.launch { settingsDataStore.setSyncServerUrl(url) }
    }

    fun setPomodoroDurations(workMinutes: Int, breakMinutes: Int) {
        viewModelScope.launch { settingsDataStore.setPomodoroDurations(workMinutes, breakMinutes) }
    }

    fun replayOnboarding() {
        viewModelScope.launch { settingsDataStore.setOnboardingCompleted(false) }
    }

    companion object {
        fun factory(settingsDataStore: SettingsDataStore): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    return SettingsViewModel(settingsDataStore) as T
                }
            }
    }
}

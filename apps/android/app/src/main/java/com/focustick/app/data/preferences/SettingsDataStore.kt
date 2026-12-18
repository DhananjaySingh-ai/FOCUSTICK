package com.focustick.app.data.preferences

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.focustick.app.domain.AppSettings
import com.focustick.app.domain.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.focusTickDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "focustick_settings"
)

class SettingsDataStore(private val context: Context) {
    private object Keys {
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val DYNAMIC_COLOR = booleanPreferencesKey("dynamic_color")
        val SYNC_SERVER_URL = stringPreferencesKey("sync_server_url")
        val POMODORO_WORK_MIN = intPreferencesKey("pomodoro_work_min")
        val POMODORO_BREAK_MIN = intPreferencesKey("pomodoro_break_min")
        val ONBOARDING_COMPLETED = booleanPreferencesKey("onboarding_completed")
        val DISCLOSURE_ACCEPTED = booleanPreferencesKey("disclosure_accepted")
        val STRICT_MODE_ACTIVE = booleanPreferencesKey("strict_mode_active")
        val STRICT_UNLOCK_EPOCH_MS = longPreferencesKey("strict_unlock_epoch_ms")
    }

    val settings: Flow<AppSettings> = context.focusTickDataStore.data.map { prefs ->
        val modeName = prefs[Keys.THEME_MODE] ?: ThemeMode.DARK.name
        val themeMode = runCatching { ThemeMode.valueOf(modeName) }.getOrDefault(ThemeMode.DARK)
        AppSettings(
            themeMode = themeMode,
            dynamicColor = prefs[Keys.DYNAMIC_COLOR] ?: false,
            syncServerUrl = prefs[Keys.SYNC_SERVER_URL] ?: "http://127.0.0.1:47821",
            pomodoroWorkMinutes = (prefs[Keys.POMODORO_WORK_MIN] ?: 25).coerceIn(1, 180),
            pomodoroBreakMinutes = (prefs[Keys.POMODORO_BREAK_MIN] ?: 5).coerceIn(1, 60),
            onboardingCompleted = prefs[Keys.ONBOARDING_COMPLETED] ?: false,
            disclosureAccepted = prefs[Keys.DISCLOSURE_ACCEPTED] ?: false,
            strictModeActive = prefs[Keys.STRICT_MODE_ACTIVE] ?: false,
            strictUnlockEpochMs = prefs[Keys.STRICT_UNLOCK_EPOCH_MS] ?: 0L
        )
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.focusTickDataStore.edit { it[Keys.THEME_MODE] = mode.name }
    }

    suspend fun setDynamicColor(enabled: Boolean) {
        context.focusTickDataStore.edit { it[Keys.DYNAMIC_COLOR] = enabled }
    }

    suspend fun setSyncServerUrl(url: String) {
        context.focusTickDataStore.edit { it[Keys.SYNC_SERVER_URL] = url.trim().trimEnd('/') }
    }

    suspend fun setPomodoroDurations(workMinutes: Int, breakMinutes: Int) {
        context.focusTickDataStore.edit {
            it[Keys.POMODORO_WORK_MIN] = workMinutes.coerceIn(1, 180)
            it[Keys.POMODORO_BREAK_MIN] = breakMinutes.coerceIn(1, 60)
        }
    }

    suspend fun setOnboardingCompleted(completed: Boolean) {
        context.focusTickDataStore.edit { it[Keys.ONBOARDING_COMPLETED] = completed }
    }

    suspend fun setDisclosureAccepted(accepted: Boolean) {
        context.focusTickDataStore.edit { it[Keys.DISCLOSURE_ACCEPTED] = accepted }
    }

    suspend fun setStrictMode(active: Boolean, unlockEpochMs: Long) {
        context.focusTickDataStore.edit {
            it[Keys.STRICT_MODE_ACTIVE] = active
            it[Keys.STRICT_UNLOCK_EPOCH_MS] = unlockEpochMs
        }
    }
}

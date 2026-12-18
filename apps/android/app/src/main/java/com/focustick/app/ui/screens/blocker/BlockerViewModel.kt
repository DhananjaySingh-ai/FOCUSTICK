package com.focustick.app.ui.screens.blocker

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.data.repository.BlockRuleRepository
import com.focustick.app.data.repository.UsageRepository
import com.focustick.app.domain.AppUsageStat
import com.focustick.app.domain.BlockMode
import com.focustick.app.domain.BlockRule
import com.focustick.app.domain.BlockRuleType
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

data class BlockerUiState(
    val rules: List<BlockRule> = emptyList(),
    val usageToday: List<AppUsageStat> = emptyList(),
    val strictLocked: Boolean = false,
    val strictUnlockEpochMs: Long = 0L
)

class BlockerViewModel(
    private val blockRuleRepository: BlockRuleRepository,
    private val settingsDataStore: SettingsDataStore,
    usageRepository: UsageRepository
) : ViewModel() {
    val uiState: StateFlow<BlockerUiState> = combine(
        blockRuleRepository.rules,
        settingsDataStore.settings,
        usageRepository.observeToday()
    ) { rules, settings, usage ->
        BlockerUiState(
            rules = rules,
            usageToday = usage,
            strictLocked = settings.isStrictLocked(),
            strictUnlockEpochMs = settings.strictUnlockEpochMs
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), BlockerUiState())

    fun addRule(
        name: String,
        type: BlockRuleType,
        targetsCsv: String,
        mode: BlockMode,
        dailyLimitMinutes: Int = 15,
        launchLimitCount: Int = 5
    ) {
        val cleanName = name.trim()
        if (cleanName.isEmpty()) return
        val targets = targetsCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        viewModelScope.launch {
            blockRuleRepository.upsert(
                BlockRule(
                    id = UUID.randomUUID().toString(),
                    name = cleanName,
                    type = type,
                    targets = targets,
                    mode = mode,
                    dailyLimitMinutes = dailyLimitMinutes.coerceIn(1, 1440),
                    launchLimitCount = launchLimitCount.coerceIn(1, 500),
                    strictMode = false,
                    enabled = true,
                    createdAt = Instant.now().toString()
                )
            )
        }
    }

    fun toggleRule(rule: BlockRule) {
        if (uiState.value.strictLocked && rule.strictMode && rule.enabled) return
        viewModelScope.launch {
            blockRuleRepository.upsert(rule.copy(enabled = !rule.enabled))
        }
    }

    fun deleteRule(rule: BlockRule) {
        if (uiState.value.strictLocked && rule.strictMode) return
        viewModelScope.launch { blockRuleRepository.delete(rule.id) }
    }

    fun lockStrictOneHour() {
        if (uiState.value.strictLocked) return
        viewModelScope.launch {
            settingsDataStore.setStrictMode(
                active = true,
                unlockEpochMs = System.currentTimeMillis() + 3_600_000L
            )
        }
    }

    companion object {
        fun factory(
            blockRuleRepository: BlockRuleRepository,
            settingsDataStore: SettingsDataStore,
            usageRepository: UsageRepository
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return BlockerViewModel(blockRuleRepository, settingsDataStore, usageRepository) as T
            }
        }
    }
}

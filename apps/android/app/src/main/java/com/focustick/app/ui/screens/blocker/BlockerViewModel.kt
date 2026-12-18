package com.focustick.app.ui.screens.blocker

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.data.repository.BlockRuleRepository
import com.focustick.app.domain.BlockRule
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class BlockerUiState(
    val rules: List<BlockRule> = emptyList(),
    val strictLocked: Boolean = false,
    val strictUnlockEpochMs: Long = 0L
)

class BlockerViewModel(
    private val blockRuleRepository: BlockRuleRepository,
    private val settingsDataStore: SettingsDataStore
) : ViewModel() {
    val uiState: StateFlow<BlockerUiState> = combine(
        blockRuleRepository.rules,
        settingsDataStore.settings
    ) { rules, settings ->
        BlockerUiState(
            rules = rules,
            strictLocked = settings.isStrictLocked(),
            strictUnlockEpochMs = settings.strictUnlockEpochMs
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), BlockerUiState())

    fun toggleRule(rule: BlockRule) {
        if (uiState.value.strictLocked && rule.strictMode && rule.enabled) return
        viewModelScope.launch {
            blockRuleRepository.upsert(rule.copy(enabled = !rule.enabled))
        }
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
            settingsDataStore: SettingsDataStore
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return BlockerViewModel(blockRuleRepository, settingsDataStore) as T
            }
        }
    }
}

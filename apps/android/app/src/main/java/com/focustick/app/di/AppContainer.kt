package com.focustick.app.di

import android.content.Context
import com.focustick.app.data.local.FocusTickDatabase
import com.focustick.app.data.preferences.SettingsDataStore
import com.focustick.app.data.repository.BlockRuleRepository
import com.focustick.app.data.repository.FocusRepository
import com.focustick.app.data.repository.HabitRepository
import com.focustick.app.data.repository.SyncRepository
import com.focustick.app.data.repository.TaskRepository
import com.focustick.app.data.repository.UsageRepository
import com.focustick.app.service.FocusRuntimeState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Simple manual dependency injection container scoped to Application lifecycle.
 */
class AppContainer(context: Context) {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    val database: FocusTickDatabase = FocusTickDatabase.getInstance(context)
    val settingsStore: SettingsDataStore = SettingsDataStore(context)

    val taskRepository: TaskRepository = TaskRepository(database.taskDao())
    val habitRepository: HabitRepository = HabitRepository(database.habitDao())
    val focusRepository: FocusRepository = FocusRepository(database.focusSessionDao())
    val blockRuleRepository: BlockRuleRepository = BlockRuleRepository(database.blockRuleDao())
    val usageRepository: UsageRepository = UsageRepository(database.usageLogDao())
    val syncRepository: SyncRepository = SyncRepository(taskRepository)

    init {
        appScope.launch {
            taskRepository.seedDefaultsIfEmpty()
            habitRepository.seedDefaultsIfEmpty()
            blockRuleRepository.seedDefaultsIfEmpty()
            usageRepository.pruneOld()
        }
        appScope.launch {
            blockRuleRepository.rules.collect { FocusRuntimeState.updateRules(it) }
        }
        appScope.launch {
            settingsStore.settings.collect {
                FocusRuntimeState.updateStrictState(it.strictModeActive, it.strictUnlockEpochMs)
            }
        }
        appScope.launch {
            focusRepository.sessions.collect { list ->
                FocusRuntimeState.updatePomodoroActive(list.any { it.endedAt == null })
            }
        }
    }
}

package com.focustick.app.ui.screens.tasks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.repository.SyncRepository
import com.focustick.app.data.repository.SyncResult
import com.focustick.app.data.repository.TaskRepository
import com.focustick.app.domain.TaskItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.util.UUID

data class TasksUiState(
    val tasks: List<TaskItem> = emptyList(),
    val isSyncing: Boolean = false,
    val syncMessage: String? = null
)

class TasksViewModel(
    private val taskRepository: TaskRepository,
    private val syncRepository: SyncRepository
) : ViewModel() {
    private val isSyncing = MutableStateFlow(false)
    private val syncMessage = MutableStateFlow<String?>(null)

    val uiState: StateFlow<TasksUiState> = combine(
        taskRepository.tasks,
        isSyncing,
        syncMessage
    ) { tasks, syncing, msg ->
        TasksUiState(tasks = tasks, isSyncing = syncing, syncMessage = msg)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TasksUiState())

    fun addTask(rawTitle: String) {
        val trimmed = rawTitle.trim()
        if (trimmed.isEmpty()) return
        viewModelScope.launch {
            taskRepository.addOrUpdate(
                TaskItem(id = UUID.randomUUID().toString(), title = trimmed)
            )
        }
    }

    fun toggleTask(id: String) {
        viewModelScope.launch { taskRepository.toggleCompleted(id) }
    }

    fun deleteTask(id: String) {
        viewModelScope.launch { taskRepository.delete(id) }
    }

    fun sync(serverUrl: String) {
        if (isSyncing.value) return
        viewModelScope.launch(Dispatchers.IO) {
            isSyncing.value = true
            val result = syncRepository.pullFromServer(serverUrl)
            syncMessage.value = when (result) {
                is SyncResult.Success -> "Synced (${result.syncedTasks})"
                is SyncResult.Error -> "Offline: ${result.message}"
            }
            isSyncing.value = false
        }
    }

    companion object {
        fun factory(
            taskRepository: TaskRepository,
            syncRepository: SyncRepository
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                return TasksViewModel(taskRepository, syncRepository) as T
            }
        }
    }
}

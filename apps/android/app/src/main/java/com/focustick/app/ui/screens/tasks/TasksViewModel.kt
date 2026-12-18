package com.focustick.app.ui.screens.tasks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.focustick.app.data.repository.SyncRepository
import com.focustick.app.data.repository.SyncResult
import com.focustick.app.data.repository.TaskRepository
import com.focustick.app.domain.NlpTaskParser
import com.focustick.app.domain.SubtaskItem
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
    val syncMessage: String? = null,
    val editingTask: TaskItem? = null
)

class TasksViewModel(
    private val taskRepository: TaskRepository,
    private val syncRepository: SyncRepository
) : ViewModel() {
    private val isSyncing = MutableStateFlow(false)
    private val syncMessage = MutableStateFlow<String?>(null)
    private val editingTask = MutableStateFlow<TaskItem?>(null)

    val uiState: StateFlow<TasksUiState> = combine(
        taskRepository.tasks,
        isSyncing,
        syncMessage,
        editingTask
    ) { tasks, syncing, msg, editing ->
        TasksUiState(tasks = tasks, isSyncing = syncing, syncMessage = msg, editingTask = editing)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TasksUiState())

    fun addTask(rawInput: String) {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return
        val parsed = NlpTaskParser.parse(trimmed)
        viewModelScope.launch {
            taskRepository.addOrUpdate(
                TaskItem(
                    id = UUID.randomUUID().toString(),
                    title = parsed.title,
                    priority = parsed.priority,
                    dueAt = parsed.dueAtIso,
                    durationMinutes = parsed.durationMinutes,
                    recurrence = parsed.recurrence,
                    constantReminder = parsed.constantReminder
                )
            )
        }
    }

    fun openEditor(task: TaskItem?) {
        editingTask.value = task
    }

    fun saveTask(task: TaskItem) {
        viewModelScope.launch {
            taskRepository.addOrUpdate(task)
            editingTask.value = null
        }
    }

    fun addSubtask(task: TaskItem, title: String) {
        val clean = title.trim()
        if (clean.isEmpty()) return
        val updated = task.copy(
            subtasks = task.subtasks + SubtaskItem(UUID.randomUUID().toString(), clean, false)
        )
        editingTask.value = updated
        viewModelScope.launch { taskRepository.addOrUpdate(updated) }
    }

    fun toggleSubtask(task: TaskItem, subtaskId: String) {
        val updated = task.copy(
            subtasks = task.subtasks.map { if (it.id == subtaskId) it.copy(done = !it.done) else it }
        )
        editingTask.value = updated
        viewModelScope.launch { taskRepository.addOrUpdate(updated) }
    }

    fun toggleTask(id: String) {
        viewModelScope.launch { taskRepository.toggleCompleted(id) }
    }

    fun deleteTask(id: String) {
        viewModelScope.launch {
            taskRepository.delete(id)
            if (editingTask.value?.id == id) editingTask.value = null
        }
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

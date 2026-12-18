package com.focustick.app.ui.screens.tasks

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.focustick.app.R
import com.focustick.app.domain.TaskItem
import com.focustick.app.ui.components.EmptyStateCard
import com.focustick.app.ui.theme.AuroraCoral
import com.focustick.app.ui.theme.AuroraSuccess
import com.focustick.app.ui.theme.AuroraViolet
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasksScreen(
    viewModel: TasksViewModel,
    syncServerUrl: String
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptic = LocalHapticFeedback.current
    var showAddSheet by remember { mutableStateOf(false) }
    var newTaskInput by remember { mutableStateOf("") }

    val today = LocalDate.now()
    val zone = ZoneId.systemDefault()
    val activeTasks = state.tasks.filter { !it.isCompleted }
    val todayTasks = activeTasks.filter { t ->
        t.dueAt == null || runCatching {
            !Instant.parse(t.dueAt).atZone(zone).toLocalDate().isAfter(today)
        }.getOrDefault(true)
    }
    val upcomingTasks = activeTasks.filter { t ->
        t.dueAt != null && runCatching {
            Instant.parse(t.dueAt).atZone(zone).toLocalDate().isAfter(today)
        }.getOrDefault(false)
    }
    val doneTasks = state.tasks.filter { it.isCompleted }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddSheet = true },
                containerColor = MaterialTheme.colorScheme.primary
            ) {
                Icon(Icons.Default.Add, contentDescription = stringResource(R.string.action_add))
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 16.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp, bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(stringResource(R.string.tasks_title), style = MaterialTheme.typography.headlineSmall)
                TextButton(onClick = { viewModel.sync(syncServerUrl) }) {
                    Icon(Icons.Default.Sync, contentDescription = null)
                    Spacer(Modifier.width(4.dp))
                    Text(state.syncMessage ?: stringResource(R.string.sync_idle))
                }
            }

            if (state.tasks.isEmpty()) {
                EmptyStateCard(stringResource(R.string.tasks_empty))
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    if (todayTasks.isNotEmpty()) {
                        item {
                            Text(
                                stringResource(R.string.tasks_section_today),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        items(todayTasks, key = { it.id }) { task ->
                            TaskRowCard(
                                task = task,
                                onToggle = {
                                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                    viewModel.toggleTask(task.id)
                                },
                                onDelete = { viewModel.deleteTask(task.id) },
                                onClick = { viewModel.openEditor(task) }
                            )
                        }
                    }

                    if (upcomingTasks.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                stringResource(R.string.tasks_section_upcoming),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        items(upcomingTasks, key = { it.id }) { task ->
                            TaskRowCard(
                                task = task,
                                onToggle = {
                                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                    viewModel.toggleTask(task.id)
                                },
                                onDelete = { viewModel.deleteTask(task.id) },
                                onClick = { viewModel.openEditor(task) }
                            )
                        }
                    }

                    if (doneTasks.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                stringResource(R.string.tasks_section_done),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        items(doneTasks, key = { it.id }) { task ->
                            TaskRowCard(
                                task = task,
                                onToggle = { viewModel.toggleTask(task.id) },
                                onDelete = { viewModel.deleteTask(task.id) },
                                onClick = { viewModel.openEditor(task) }
                            )
                        }
                    }
                    item { Spacer(Modifier.height(80.dp)) }
                }
            }
        }
    }

    if (showAddSheet) {
        ModalBottomSheet(onDismissRequest = { showAddSheet = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(stringResource(R.string.action_add), style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(
                    value = newTaskInput,
                    onValueChange = { newTaskInput = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text(stringResource(R.string.tasks_input_hint)) },
                    singleLine = true
                )
                Button(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        if (newTaskInput.isNotBlank()) {
                            viewModel.addTask(newTaskInput)
                            newTaskInput = ""
                            showAddSheet = false
                        }
                    }
                ) {
                    Text(stringResource(R.string.action_save))
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }

    val editing = state.editingTask
    if (editing != null) {
        var title by remember(editing.id) { mutableStateOf(editing.title) }
        var notes by remember(editing.id) { mutableStateOf(editing.notes) }
        var subInput by remember(editing.id) { mutableStateOf("") }

        ModalBottomSheet(onDismissRequest = { viewModel.openEditor(null) }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(stringResource(R.string.tasks_edit_title), style = MaterialTheme.typography.titleMedium)
                    IconButton(onClick = { viewModel.deleteTask(editing.id) }) {
                        Icon(Icons.Default.Delete, contentDescription = stringResource(R.string.action_delete), tint = AuroraCoral)
                    }
                }
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text(stringResource(R.string.tasks_notes_hint)) }
                )
                editing.subtasks.forEach { sub ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = sub.done,
                            onCheckedChange = { viewModel.toggleSubtask(editing, sub.id) }
                        )
                        Text(
                            sub.title,
                            textDecoration = if (sub.done) TextDecoration.LineThrough else TextDecoration.None
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = subInput,
                        onValueChange = { subInput = it },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text(stringResource(R.string.tasks_subtask_hint)) },
                        singleLine = true
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(onClick = {
                        viewModel.addSubtask(editing, subInput)
                        subInput = ""
                    }) {
                        Text(stringResource(R.string.action_add))
                    }
                }
                Button(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { viewModel.saveTask(editing.copy(title = title.trim().ifEmpty { editing.title }, notes = notes)) }
                ) {
                    Text(stringResource(R.string.action_save))
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TaskRowCard(
    task: TaskItem,
    onToggle: () -> Unit,
    onDelete: () -> Unit,
    onClick: () -> Unit
) {
    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { value ->
            when (value) {
                SwipeToDismissBoxValue.StartToEnd -> {
                    onToggle()
                    false
                }
                SwipeToDismissBoxValue.EndToStart -> {
                    onDelete()
                    true
                }
                SwipeToDismissBoxValue.Settled -> false
            }
        }
    )

    SwipeToDismissBox(
        state = dismissState,
        backgroundContent = {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 20.dp),
                contentAlignment = if (dismissState.targetValue == SwipeToDismissBoxValue.StartToEnd) {
                    Alignment.CenterStart
                } else {
                    Alignment.CenterEnd
                }
            ) {
                if (dismissState.targetValue == SwipeToDismissBoxValue.StartToEnd) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = AuroraSuccess)
                } else if (dismissState.targetValue == SwipeToDismissBoxValue.EndToStart) {
                    Icon(Icons.Default.Delete, contentDescription = null, tint = AuroraCoral)
                }
            }
        }
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(onClick = onClick),
            shape = MaterialTheme.shapes.large
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Checkbox(checked = task.isCompleted, onCheckedChange = { onToggle() })
                Spacer(Modifier.width(4.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = task.title,
                        style = MaterialTheme.typography.bodyLarge,
                        textDecoration = if (task.isCompleted) TextDecoration.LineThrough else TextDecoration.None
                    )
                    if (task.priority > 0 || task.subtasks.isNotEmpty()) {
                        val badgeColor = when (task.priority) {
                            3 -> AuroraCoral
                            2 -> AuroraViolet
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        }
                        Text(
                            text = buildString {
                                if (task.priority > 0) append("P${task.priority}")
                                if (task.subtasks.isNotEmpty()) {
                                    if (isNotEmpty()) append(" • ")
                                    append("${task.subtasks.count { it.done }}/${task.subtasks.size} steps")
                                }
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = badgeColor
                        )
                    }
                }
            }
        }
    }
}

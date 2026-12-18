package com.focustick.app.ui.screens.blocker

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.focustick.app.R
import com.focustick.app.blocker.StrictDeviceAdminReceiver
import com.focustick.app.blocker.UsageStatsHelper
import com.focustick.app.domain.BlockMode
import com.focustick.app.domain.BlockRuleType
import com.focustick.app.ui.theme.AuroraCoral
import com.focustick.app.ui.theme.AuroraSuccess
import com.focustick.app.ui.theme.AuroraViolet

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BlockerScreen(viewModel: BlockerViewModel) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val dpm = remember { context.getSystemService(DevicePolicyManager::class.java) }
    val adminComp = remember { ComponentName(context, StrictDeviceAdminReceiver::class.java) }
    var hasAccessibility by remember { mutableStateOf(isAccessibilityServiceEnabled(context)) }
    var hasUsage by remember { mutableStateOf(UsageStatsHelper.hasUsageStatsPermission(context)) }
    var hasAdmin by remember { mutableStateOf(dpm?.isAdminActive(adminComp) == true) }
    var showAddDialog by remember { mutableStateOf(false) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hasAccessibility = isAccessibilityServiceEnabled(context)
                hasUsage = UsageStatsHelper.hasUsageStatsPermission(context)
                hasAdmin = dpm?.isAdminActive(adminComp) == true
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddDialog = true },
                containerColor = MaterialTheme.colorScheme.primary
            ) {
                Icon(Icons.Default.Add, contentDescription = stringResource(R.string.blocker_add_rule))
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.blocker_title), style = MaterialTheme.typography.headlineSmall)
            }

            // 3 Permission status cards
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PermissionStatusCard(
                        title = if (hasAccessibility) {
                            stringResource(R.string.blocker_accessibility_enabled)
                        } else {
                            stringResource(R.string.blocker_accessibility_btn)
                        },
                        granted = hasAccessibility,
                        onClick = { context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                    )
                    PermissionStatusCard(
                        title = if (hasUsage) stringResource(R.string.blocker_usage_granted) else stringResource(R.string.blocker_usage_btn),
                        granted = hasUsage,
                        onClick = { context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
                    )
                    PermissionStatusCard(
                        title = stringResource(R.string.blocker_device_admin_btn),
                        granted = hasAdmin,
                        onClick = {
                            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComp)
                            }
                            context.startActivity(intent)
                        }
                    )
                }
            }

            // Strict mode card
            item {
                Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = if (state.strictLocked) {
                                stringResource(R.string.blocker_strict_locked)
                            } else {
                                stringResource(R.string.blocker_strict_unlocked)
                            },
                            style = MaterialTheme.typography.titleMedium,
                            color = if (state.strictLocked) AuroraCoral else MaterialTheme.colorScheme.onSurface
                        )
                        Button(
                            enabled = !state.strictLocked,
                            onClick = { viewModel.lockStrictOneHour() }
                        ) {
                            Text(stringResource(R.string.blocker_strict_lock_1h))
                        }
                    }
                }
            }

            // Today's Screen Time bar chart
            if (state.usageToday.isNotEmpty()) {
                item {
                    val maxMin = state.usageToday.maxOf { it.minutesToday.coerceAtLeast(1) }.coerceAtLeast(1)
                    Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(stringResource(R.string.blocker_usage_chart), style = MaterialTheme.typography.titleMedium)
                            state.usageToday.take(5).forEach { entry ->
                                val ratio = (entry.minutesToday.toFloat() / maxMin.toFloat()).coerceIn(0.05f, 1f)
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(entry.packageName.substringAfterLast('.'), style = MaterialTheme.typography.bodySmall)
                                        Text("${entry.minutesToday}m", style = MaterialTheme.typography.bodySmall)
                                    }
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(8.dp)
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(MaterialTheme.colorScheme.surfaceVariant)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth(ratio)
                                                .height(8.dp)
                                                .clip(RoundedCornerShape(4.dp))
                                                .background(AuroraViolet)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item {
                Text(stringResource(R.string.blocker_rules_title), style = MaterialTheme.typography.titleMedium)
            }

            items(state.rules, key = { it.id }) { rule ->
                Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(rule.name, style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "${rule.type.name} • ${rule.mode.name}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Switch(
                            checked = rule.enabled,
                            onCheckedChange = { viewModel.toggleRule(rule) }
                        )
                        if (!(state.strictLocked && rule.strictMode)) {
                            IconButton(onClick = { viewModel.deleteRule(rule) }) {
                                Icon(
                                    Icons.Default.Delete,
                                    contentDescription = stringResource(R.string.action_delete),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(80.dp)) }
        }
    }

    if (showAddDialog) {
        var name by remember { mutableStateOf("") }
        var targets by remember { mutableStateOf("") }
        var type by remember { mutableStateOf(BlockRuleType.WEBSITE) }
        var mode by remember { mutableStateOf(BlockMode.ALWAYS) }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text(stringResource(R.string.blocker_add_rule)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text(stringResource(R.string.blocker_rule_name)) },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = targets,
                        onValueChange = { targets = it },
                        label = { Text(stringResource(R.string.blocker_rule_targets)) },
                        singleLine = true
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(BlockRuleType.WEBSITE, BlockRuleType.APP, BlockRuleType.KEYWORD).forEach { t ->
                            FilterChip(
                                selected = type == t,
                                onClick = { type = t },
                                label = { Text(t.name.lowercase()) }
                            )
                        }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(BlockMode.ALWAYS, BlockMode.POMODORO_ONLY, BlockMode.DAILY_LIMIT).forEach { m ->
                            FilterChip(
                                selected = mode == m,
                                onClick = { mode = m },
                                label = { Text(m.name.lowercase().replace('_', ' ')) }
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    viewModel.addRule(name, type, targets, mode)
                    showAddDialog = false
                }) {
                    Text(stringResource(R.string.action_save))
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text(stringResource(R.string.action_cancel))
                }
            }
        )
    }
}

private fun isAccessibilityServiceEnabled(context: Context): Boolean {
    return runCatching {
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val expectedComponent = "${context.packageName}/com.focustick.app.blocker.FocusAccessibilityService"
        enabled.split(':').any { entry ->
            entry.equals(expectedComponent, ignoreCase = true) ||
                entry.startsWith("${context.packageName}/", ignoreCase = true)
        }
    }.getOrDefault(false)
}

@Composable
private fun PermissionStatusCard(
    title: String,
    granted: Boolean,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        onClick = onClick
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(title, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(if (granted) AuroraSuccess else AuroraCoral)
            )
        }
    }
}

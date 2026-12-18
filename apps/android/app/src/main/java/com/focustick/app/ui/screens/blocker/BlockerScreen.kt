package com.focustick.app.ui.screens.blocker

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.focustick.app.R
import com.focustick.app.blocker.StrictDeviceAdminReceiver
import com.focustick.app.blocker.UsageStatsHelper

@Composable
fun BlockerScreen(viewModel: BlockerViewModel) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val hasUsage = UsageStatsHelper.hasUsageStatsPermission(context)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(stringResource(R.string.blocker_title), style = MaterialTheme.typography.headlineSmall)
        }

        item {
            Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        stringResource(R.string.blocker_permissions_title),
                        style = MaterialTheme.typography.titleMedium
                    )
                    Button(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                    ) {
                        Text(stringResource(R.string.blocker_accessibility_btn))
                    }
                    Button(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
                    ) {
                        Text(
                            if (hasUsage) {
                                stringResource(R.string.blocker_usage_granted)
                            } else {
                                stringResource(R.string.blocker_usage_btn)
                            }
                        )
                    }
                    Button(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            val comp = ComponentName(context, StrictDeviceAdminReceiver::class.java)
                            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, comp)
                            }
                            context.startActivity(intent)
                        }
                    ) {
                        Text(stringResource(R.string.blocker_device_admin_btn))
                    }
                }
            }
        }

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
                        style = MaterialTheme.typography.titleMedium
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

        item {
            Text(stringResource(R.string.blocker_rules_title), style = MaterialTheme.typography.titleMedium)
        }

        items(state.rules, key = { it.id }) { rule ->
            Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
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
                }
            }
        }
    }
}

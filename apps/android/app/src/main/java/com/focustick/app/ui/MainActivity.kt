package com.focustick.app.ui

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.focustick.app.blocker.StrictDeviceAdminReceiver
import com.focustick.app.blocker.UsageStatsHelper
import com.focustick.app.data.FocusTickStore
import com.focustick.app.data.TaskItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.UUID

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        FocusTickStore.loadStrictState(this)

        setContent {
            MaterialTheme(colorScheme = darkColorScheme(background = Color(0xFF0B1020))) {
                FocusTickAndroidApp()
            }
        }
    }
}

@Composable
fun FocusTickAndroidApp() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedTab by remember { mutableIntStateOf(0) }
    var quickInput by remember { mutableStateOf("") }
    var refreshKey by remember { mutableIntStateOf(0) }
    var syncStatus by remember { mutableStateOf("Local mode") }

    Scaffold(
        bottomBar = {
            NavigationBar {
                listOf("Tasks", "Habits", "Focus", "Blocker").forEachIndexed { idx, label ->
                    NavigationBarItem(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        icon = { Text(label.take(1)) },
                        label = { Text(label) }
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("FocusTick", style = MaterialTheme.typography.headlineSmall)
                TextButton(onClick = {
                    scope.launch(Dispatchers.IO) {
                        val ok = FocusTickStore.syncFromDesktopServer()
                        syncStatus = if (ok) "Synced with Desktop" else "Desktop offline (local mode)"
                        refreshKey++
                    }
                }) {
                    Text(syncStatus)
                }
            }

            Spacer(Modifier.height(10.dp))

            when (selectedTab) {
                0 -> {
                    Row(modifier = Modifier.fillMaxWidth()) {
                        OutlinedTextField(
                            value = quickInput,
                            onValueChange = { quickInput = it },
                            modifier = Modifier.weight(1f),
                            placeholder = { Text("Add task (e.g. Study math !high)") }
                        )
                        Spacer(Modifier.width(8.dp))
                        Button(onClick = {
                            if (quickInput.isNotBlank()) {
                                FocusTickStore.tasks.add(
                                    0,
                                    TaskItem(UUID.randomUUID().toString(), quickInput.trim())
                                )
                                quickInput = ""
                                refreshKey++
                            }
                        }) {
                            Text("Add")
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(FocusTickStore.tasks, key = { "${it.id}-$refreshKey" }) { task ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(task.title)
                                    Checkbox(
                                        checked = task.completed,
                                        onCheckedChange = { checked ->
                                            val idx = FocusTickStore.tasks.indexOfFirst { it.id == task.id }
                                            if (idx >= 0) {
                                                FocusTickStore.tasks[idx] = task.copy(completed = checked)
                                                refreshKey++
                                            }
                                        }
                                    )
                                }
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(FocusTickStore.habits, key = { "${it.id}-$refreshKey" }) { habit ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text(habit.name)
                                        Text("Streak: ${habit.streak} days", style = MaterialTheme.typography.bodySmall)
                                    }
                                    Button(onClick = {
                                        val idx = FocusTickStore.habits.indexOfFirst { it.id == habit.id }
                                        if (idx >= 0) {
                                            val nextDone = !habit.completedToday
                                            FocusTickStore.habits[idx] = habit.copy(
                                                completedToday = nextDone,
                                                streak = if (nextDone) habit.streak + 1 else maxOf(0, habit.streak - 1)
                                            )
                                            refreshKey++
                                        }
                                    }) {
                                        Text(if (habit.completedToday) "Done" else "Check in")
                                    }
                                }
                            }
                        }
                    }
                }
                2 -> {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text("Pomodoro & Focus Guard", style = MaterialTheme.typography.titleMedium)
                            Spacer(Modifier.height(8.dp))
                            Text(if (FocusTickStore.pomodoroActive) "Focus Lock ACTIVE (25:00)" else "Ready for Deep Work")
                            Spacer(Modifier.height(12.dp))
                            Button(onClick = {
                                FocusTickStore.pomodoroActive = !FocusTickStore.pomodoroActive
                                refreshKey++
                            }) {
                                Text(if (FocusTickStore.pomodoroActive) "End Focus Session" else "Start 25m Focus")
                            }
                        }
                    }
                }
                3 -> {
                    val hasUsage = UsageStatsHelper.hasUsageStatsPermission(context)
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Android Blocker Permissions", style = MaterialTheme.typography.titleMedium)
                                Button(onClick = {
                                    context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                                }) {
                                    Text("1. Enable Accessibility Service (App & Shorts Blocker)")
                                }
                                Button(onClick = {
                                    context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                }) {
                                    Text(if (hasUsage) "2. Usage Access Granted" else "2. Grant Usage Access (Screen Time & Limits)")
                                }
                                Button(onClick = {
                                    val comp = ComponentName(context, StrictDeviceAdminReceiver::class.java)
                                    val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                        putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, comp)
                                    }
                                    context.startActivity(intent)
                                }) {
                                    Text("3. Enable Device Admin (Strict Mode Anti-Uninstall)")
                                }
                            }
                        }

                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    if (FocusTickStore.isStrictLocked()) "Strict Mode: LOCKED (1h)" else "Strict Mode: Unlocked",
                                    style = MaterialTheme.typography.titleMedium
                                )
                                Button(
                                    enabled = !FocusTickStore.isStrictLocked(),
                                    onClick = {
                                        FocusTickStore.strictModeActive = true
                                        FocusTickStore.strictUnlockEpochMs = System.currentTimeMillis() + 3_600_000L
                                        FocusTickStore.persistStrictState(context)
                                        refreshKey++
                                    }
                                ) {
                                    Text("Lock Strict Mode for 1 Hour")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

package com.focustick.app.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.focustick.app.FocusTickApp
import com.focustick.app.R
import com.focustick.app.ui.screens.blocker.BlockerScreen
import com.focustick.app.ui.screens.blocker.BlockerViewModel
import com.focustick.app.ui.screens.focus.FocusScreen
import com.focustick.app.ui.screens.focus.FocusViewModel
import com.focustick.app.ui.screens.habits.HabitsScreen
import com.focustick.app.ui.screens.habits.HabitsViewModel
import com.focustick.app.ui.screens.onboarding.OnboardingScreen
import com.focustick.app.ui.screens.settings.SettingsScreen
import com.focustick.app.ui.screens.settings.SettingsViewModel
import com.focustick.app.ui.screens.tasks.TasksScreen
import com.focustick.app.ui.screens.tasks.TasksViewModel
import com.focustick.app.ui.theme.FocusTickTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as FocusTickApp).container
        val initialTab = intent.getIntExtra("start_tab", 0).coerceIn(0, 4)

        setContent {
            val settings by container.settingsStore.settings.collectAsStateWithLifecycle(
                initialValue = com.focustick.app.domain.AppSettings()
            )
            val scope = rememberCoroutineScope()
            FocusTickTheme(
                themeMode = settings.themeMode,
                dynamicColor = settings.dynamicColor
            ) {
                if (!settings.onboardingCompleted) {
                    OnboardingScreen(
                        onFinish = {
                            scope.launch { container.settingsStore.setOnboardingCompleted(true) }
                        }
                    )
                } else {
                    FocusTickRoot(container, settings.syncServerUrl, settings.disclosureAccepted, initialTab)
                }
            }
        }
    }
}

@Composable
private fun FocusTickRoot(
    container: com.focustick.app.di.AppContainer,
    syncServerUrl: String,
    disclosureAccepted: Boolean,
    initialTab: Int = 0
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedTab by rememberSaveable { mutableIntStateOf(initialTab) }
    var showDisclosure by remember { mutableStateOf(false) }

    val notifLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
        onResult = { }
    )
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    val reduceMotion = remember {
        runCatching {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) == 0f
        }.getOrDefault(false)
    }

    val tasksVm: TasksViewModel = viewModel(
        factory = TasksViewModel.factory(container.taskRepository, container.syncRepository)
    )
    val habitsVm: HabitsViewModel = viewModel(
        factory = HabitsViewModel.factory(container.habitRepository)
    )
    val focusVm: FocusViewModel = viewModel(
        factory = FocusViewModel.factory(container.focusRepository, container.settingsStore)
    )
    val blockerVm: BlockerViewModel = viewModel(
        factory = BlockerViewModel.factory(
            container.blockRuleRepository,
            container.settingsStore,
            container.usageRepository
        )
    )
    val settingsVm: SettingsViewModel = viewModel(
        factory = SettingsViewModel.factory(container.settingsStore)
    )

    val navItems = listOf(
        R.string.nav_tasks to Icons.Default.Checklist,
        R.string.nav_habits to Icons.Default.Repeat,
        R.string.nav_focus to Icons.Default.Timer,
        R.string.nav_blocker to Icons.Default.Shield,
        R.string.nav_settings to Icons.Default.Settings
    )

    Scaffold(
        bottomBar = {
            NavigationBar {
                navItems.forEachIndexed { idx, (labelRes, icon) ->
                    NavigationBarItem(
                        selected = selectedTab == idx,
                        onClick = {
                            if (idx == 3 && !disclosureAccepted) {
                                showDisclosure = true
                            } else {
                                selectedTab = idx
                            }
                        },
                        icon = { Icon(icon, contentDescription = stringResource(labelRes)) },
                        label = { Text(stringResource(labelRes)) }
                    )
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            AnimatedContent(
                targetState = selectedTab,
                transitionSpec = {
                    val dur = if (reduceMotion) 0 else 180
                    fadeIn(tween(dur)) togetherWith fadeOut(tween(dur))
                },
                label = "nav_transition"
            ) { tab ->
                when (tab) {
                    0 -> TasksScreen(tasksVm, syncServerUrl)
                    1 -> HabitsScreen(habitsVm)
                    2 -> FocusScreen(focusVm)
                    3 -> BlockerScreen(blockerVm)
                    4 -> SettingsScreen(settingsVm, onShowDisclosure = { showDisclosure = true })
                }
            }
        }
    }

    if (showDisclosure) {
        AlertDialog(
            onDismissRequest = { showDisclosure = false },
            title = { Text(stringResource(R.string.disclosure_title)) },
            text = { Text(stringResource(R.string.disclosure_body)) },
            confirmButton = {
                Button(onClick = {
                    scope.launch { container.settingsStore.setDisclosureAccepted(true) }
                    showDisclosure = false
                    selectedTab = 3
                }) {
                    Text(stringResource(R.string.disclosure_accept))
                }
            },
            dismissButton = {
                TextButton(onClick = { showDisclosure = false }) {
                    Text(stringResource(R.string.action_cancel))
                }
            }
        )
    }
}

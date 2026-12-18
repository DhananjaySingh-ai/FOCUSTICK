package com.focustick.app.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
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
import com.focustick.app.ui.screens.settings.SettingsScreen
import com.focustick.app.ui.screens.settings.SettingsViewModel
import com.focustick.app.ui.screens.tasks.TasksScreen
import com.focustick.app.ui.screens.tasks.TasksViewModel
import com.focustick.app.ui.theme.FocusTickTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val container = (application as FocusTickApp).container
        val initialTab = intent.getIntExtra("start_tab", 0).coerceIn(0, 4)

        setContent {
            val settings by container.settingsStore.settings.collectAsStateWithLifecycle(
                initialValue = com.focustick.app.domain.AppSettings()
            )
            FocusTickTheme(
                themeMode = settings.themeMode,
                dynamicColor = settings.dynamicColor
            ) {
                FocusTickRoot(container, settings.syncServerUrl, initialTab)
            }
        }
    }
}

@Composable
private fun FocusTickRoot(
    container: com.focustick.app.di.AppContainer,
    syncServerUrl: String,
    initialTab: Int = 0
) {
    var selectedTab by rememberSaveable { mutableIntStateOf(initialTab) }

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
                        onClick = { selectedTab = idx },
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
            when (selectedTab) {
                0 -> TasksScreen(tasksVm, syncServerUrl)
                1 -> HabitsScreen(habitsVm)
                2 -> FocusScreen(focusVm)
                3 -> BlockerScreen(blockerVm)
                4 -> SettingsScreen(settingsVm)
            }
        }
    }
}

package com.focustick.app.ui.screens.focus

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.focustick.app.R
import com.focustick.app.alarm.AlarmScheduler
import com.focustick.app.ui.theme.AuroraAqua
import com.focustick.app.ui.theme.AuroraViolet
import java.util.Locale

@Composable
fun FocusScreen(viewModel: FocusViewModel) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val timer = state.timer
    val displaySeconds = if (timer.running) timer.remainingSeconds else state.workMinutes * 60
    val progressTarget = if (timer.running && timer.totalSeconds > 0) {
        1f - (timer.remainingSeconds.toFloat() / timer.totalSeconds.toFloat())
    } else {
        0f
    }
    val animatedProgress by animateFloatAsState(
        targetValue = progressTarget.coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 600),
        label = "focus_ring"
    )

    val lifecycleOwner = LocalLifecycleOwner.current
    var alarmEnabled by remember { mutableStateOf(AlarmScheduler.isEnabled(context)) }
    var alarmHour by remember { mutableIntStateOf(AlarmScheduler.getHour(context)) }
    var alarmMinute by remember { mutableIntStateOf(AlarmScheduler.getMinute(context)) }
    var canExactAlarm by remember { mutableStateOf(AlarmScheduler.canScheduleExactAlarms(context)) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                canExactAlarm = AlarmScheduler.canScheduleExactAlarms(context)
                if (canExactAlarm && alarmEnabled) {
                    AlarmScheduler.rescheduleIfEnabled(context)
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(stringResource(R.string.focus_title), style = MaterialTheme.typography.headlineSmall)

        Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text(
                    text = if (timer.running) {
                        stringResource(R.string.focus_active)
                    } else {
                        stringResource(R.string.focus_ready)
                    },
                    style = MaterialTheme.typography.titleMedium,
                    color = if (timer.running) AuroraAqua else MaterialTheme.colorScheme.onSurfaceVariant
                )

                val trackColor = MaterialTheme.colorScheme.surfaceVariant
                Box(modifier = Modifier.size(210.dp), contentAlignment = Alignment.Center) {
                    Canvas(modifier = Modifier.size(210.dp)) {
                        val stroke = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round)
                        drawArc(
                            color = trackColor,
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = stroke
                        )
                        drawArc(
                            color = if (timer.running) AuroraAqua else AuroraViolet,
                            startAngle = -90f,
                            sweepAngle = animatedProgress * 360f,
                            useCenter = false,
                            style = stroke
                        )
                    }
                    Text(
                        text = String.format(Locale.US, "%02d:%02d", displaySeconds / 60, displaySeconds % 60),
                        fontSize = 44.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                if (!timer.running) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(15, 25, 45).forEach { mins ->
                            FilterChip(
                                selected = state.workMinutes == mins,
                                onClick = { viewModel.setPresetMinutes(mins) },
                                label = { Text("${mins}m") }
                            )
                        }
                    }
                    Button(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { viewModel.startSession(context, state.workMinutes) }
                    ) {
                        Text(stringResource(R.string.focus_start_session, state.workMinutes))
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        OutlinedButton(
                            modifier = Modifier.weight(1f),
                            onClick = { viewModel.togglePause(context) }
                        ) {
                            Text(
                                if (timer.paused) stringResource(R.string.action_resume)
                                else stringResource(R.string.action_pause)
                            )
                        }
                        Button(
                            modifier = Modifier.weight(1f),
                            onClick = { viewModel.stopSession(context) }
                        ) {
                            Text(stringResource(R.string.action_stop))
                        }
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    stringResource(R.string.focus_sessions_today, state.sessionsToday),
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    stringResource(R.string.focus_minutes_today, state.minutesToday),
                    style = MaterialTheme.typography.titleMedium,
                    color = AuroraAqua
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            stringResource(R.string.alarm_schedule_title),
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = if (alarmEnabled) {
                                stringResource(R.string.alarm_schedule_enabled, alarmHour, alarmMinute)
                            } else {
                                stringResource(R.string.alarm_schedule_disabled)
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = alarmEnabled,
                        onCheckedChange = { checked ->
                            alarmEnabled = checked
                            AlarmScheduler.saveAlarm(context, checked, alarmHour, alarmMinute)
                        }
                    )
                }
                if (!canExactAlarm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    Text(
                        text = stringResource(R.string.alarm_exact_perm_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                    OutlinedButton(onClick = {
                        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                            data = Uri.parse("package:${context.packageName}")
                        }
                        context.startActivity(intent)
                    }) {
                        Text(stringResource(R.string.alarm_exact_perm_btn))
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(6 to 0, 7 to 0, 8 to 30).forEach { (h, m) ->
                        FilterChip(
                            selected = alarmHour == h && alarmMinute == m,
                            onClick = {
                                alarmHour = h
                                alarmMinute = m
                                if (alarmEnabled) AlarmScheduler.saveAlarm(context, true, h, m)
                            },
                            label = { Text(String.format(Locale.US, "%02d:%02d", h, m)) }
                        )
                    }
                }
                Spacer(Modifier.height(2.dp))
            }
        }
    }
}

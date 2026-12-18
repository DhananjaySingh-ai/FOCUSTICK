package com.focustick.app.alarm

import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.focustick.app.R
import com.focustick.app.ui.theme.FocusTickTheme
import kotlin.random.Random

class StrictAlarmActivity : ComponentActivity() {
    private var toneGenerator: ToneGenerator? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // Block back button until puzzle is solved
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = Unit
        })

        runCatching {
            toneGenerator = ToneGenerator(AudioManager.STREAM_ALARM, 85)
            toneGenerator?.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 60_000)
        }

        val a = Random.nextInt(15, 40)
        val b = Random.nextInt(12, 29)
        val expected = (a * b + 11).toString()

        setContent {
            FocusTickTheme {
                var answer by remember { mutableStateOf("") }
                var error by remember { mutableStateOf(false) }

                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .systemBarsPadding()
                            .padding(28.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = stringResource(R.string.alarm_title),
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.headlineSmall
                        )
                        Spacer(Modifier.height(12.dp))
                        Text(
                            text = stringResource(R.string.alarm_prompt, a, b),
                            style = MaterialTheme.typography.titleMedium
                        )
                        Spacer(Modifier.height(14.dp))
                        OutlinedTextField(
                            value = answer,
                            onValueChange = {
                                answer = it
                                error = false
                            },
                            label = { Text(stringResource(R.string.alarm_answer_label)) }
                        )
                        if (error) {
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = stringResource(R.string.alarm_wrong),
                                color = MaterialTheme.colorScheme.error
                            )
                        }
                        Spacer(Modifier.height(16.dp))
                        Button(onClick = {
                            if (answer.trim() == expected) {
                                stopTone()
                                finish()
                            } else {
                                error = true
                            }
                        }) {
                            Text(stringResource(R.string.alarm_silence))
                        }
                    }
                }
            }
        }
    }

    private fun stopTone() {
        runCatching {
            toneGenerator?.stopTone()
            toneGenerator?.release()
        }
        toneGenerator = null
    }

    override fun onDestroy() {
        stopTone()
        super.onDestroy()
    }
}

package com.focustick.app.alarm

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.random.Random

class StrictAlarmActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val a = Random.nextInt(15, 40)
        val b = Random.nextInt(12, 29)
        val expected = (a * b + 11).toString()

        setContent {
            var answer by remember { mutableStateOf("") }
            var error by remember { mutableStateOf("") }

            Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFF0B1020)) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(28.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("Strict Morning Alarm", color = Color(0xFFFCA5A5), fontSize = 24.sp)
                    Spacer(Modifier.height(12.dp))
                    Text("Solve to dismiss: $a × $b + 11", color = Color.White, fontSize = 18.sp)
                    Spacer(Modifier.height(14.dp))
                    OutlinedTextField(
                        value = answer,
                        onValueChange = { answer = it },
                        label = { Text("Answer") }
                    )
                    if (error.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Text(error, color = Color(0xFFFCA5A5))
                    }
                    Spacer(Modifier.height(16.dp))
                    Button(onClick = {
                        if (answer.trim() == expected) {
                            finish()
                        } else {
                            error = "Incorrect answer — try again."
                        }
                    }) {
                        Text("Silence Alarm")
                    }
                }
            }
        }
    }
}

package com.focustick.app.blocker

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class BlockOverlayActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val reason = intent.getStringExtra("reason") ?: "Blocked by FocusTick"
        val target = intent.getStringExtra("target") ?: ""

        setContent {
            Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFF0B1020)) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(28.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "Stay Focused",
                        color = Color(0xFFEEF2FF),
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = reason,
                        color = Color(0xFFFCA5A5),
                        fontSize = 16.sp,
                        modifier = Modifier
                            .background(Color(0x2AEF4444))
                            .padding(12.dp)
                    )
                    if (target.isNotBlank()) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(text = target, color = Color(0xFF94A3B8), fontSize = 13.sp)
                    }
                    Spacer(modifier = Modifier.height(24.dp))
                    Button(onClick = { finish() }) {
                        Text("Return to Tasks")
                    }
                }
            }
        }
    }
}

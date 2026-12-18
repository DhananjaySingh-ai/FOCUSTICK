package com.focustick.app.service

import com.focustick.app.domain.BlockRule
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * Thread-safe snapshot shared with AccessibilityService & DeviceAdminReceiver.
 * Populated continuously from Room and DataStore via AppContainer.
 */
object FocusRuntimeState {
    private val rulesRef = AtomicReference<List<BlockRule>>(emptyList())
    private val strictActiveRef = AtomicBoolean(false)
    private val strictUnlockEpochRef = AtomicLong(0L)
    private val pomodoroActiveRef = AtomicBoolean(false)

    val blockRules: List<BlockRule> get() = rulesRef.get()
    val pomodoroActive: Boolean get() = pomodoroActiveRef.get()

    fun updateRules(rules: List<BlockRule>) {
        rulesRef.set(rules)
    }

    fun updateStrictState(active: Boolean, unlockEpochMs: Long) {
        strictActiveRef.set(active)
        strictUnlockEpochRef.set(unlockEpochMs)
    }

    fun updatePomodoroActive(active: Boolean) {
        pomodoroActiveRef.set(active)
    }

    fun isStrictLocked(nowMs: Long = System.currentTimeMillis()): Boolean {
        if (!strictActiveRef.get()) return false
        val until = strictUnlockEpochRef.get()
        return until == 0L || nowMs < until
    }
}

package com.focustick.app

import com.focustick.app.service.FocusRuntimeState
import com.focustick.app.service.PomodoroStateHolder
import com.focustick.app.service.PomodoroTimerState
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PomodoroStateTest {
    @After
    fun reset() {
        PomodoroStateHolder.update(PomodoroTimerState())
        FocusRuntimeState.updateStrictState(active = false, unlockEpochMs = 0L)
    }

    @Test
    fun updatingPomodoroStateSyncsFocusRuntimeFlag() {
        assertFalse(FocusRuntimeState.pomodoroActive)
        PomodoroStateHolder.update(
            PomodoroTimerState(sessionId = "s1", running = true, paused = false, totalSeconds = 1500, remainingSeconds = 1500)
        )
        assertTrue(FocusRuntimeState.pomodoroActive)
        assertEquals("s1", PomodoroStateHolder.state.value.sessionId)

        PomodoroStateHolder.update(PomodoroTimerState())
        assertFalse(FocusRuntimeState.pomodoroActive)
    }

    @Test
    fun strictLockRespectsExpirationTimestamp() {
        FocusRuntimeState.updateStrictState(active = true, unlockEpochMs = 1_000L)
        assertTrue(FocusRuntimeState.isStrictLocked(nowMs = 500L))
        assertFalse(FocusRuntimeState.isStrictLocked(nowMs = 1_500L))
    }
}

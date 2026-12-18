package com.focustick.app

import com.focustick.app.domain.HabitStreakCalculator
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class HabitStreakCalculatorTest {
    private val today = LocalDate.of(2026, 12, 18)

    @Test
    fun emptyCheckInsReturnsZero() {
        assertEquals(0 to 0, HabitStreakCalculator.calculate(emptyMap(), 1, today))
    }

    @Test
    fun activeStreakIncludingTodayAndYesterday() {
        val checkIns = mapOf(
            "2026-12-18" to 1,
            "2026-12-17" to 1,
            "2026-12-16" to 1
        )
        assertEquals(3 to 3, HabitStreakCalculator.calculate(checkIns, 1, today))
    }

    @Test
    fun yesterdayStreakSurvivesWhenTodayNotDoneYet() {
        val checkIns = mapOf(
            "2026-12-17" to 1,
            "2026-12-16" to 1
        )
        assertEquals(2 to 2, HabitStreakCalculator.calculate(checkIns, 1, today))
    }

    @Test
    fun missedYesterdayResetsCurrentStreakButKeepsLongest() {
        val checkIns = mapOf(
            "2026-12-10" to 1,
            "2026-12-11" to 1,
            "2026-12-12" to 1,
            "2026-12-13" to 1
        )
        assertEquals(0 to 4, HabitStreakCalculator.calculate(checkIns, 1, today))
    }

    @Test
    fun partialCountBelowTargetDoesNotCount() {
        val checkIns = mapOf(
            "2026-12-18" to 2,
            "2026-12-17" to 3,
            "2026-12-16" to 3
        )
        assertEquals(2 to 2, HabitStreakCalculator.calculate(checkIns, 3, today))
    }
}

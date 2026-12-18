package com.focustick.app.domain

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * Computes date-based habit streaks purely from per-day check-in counts.
 * Resets current streak to 0 as soon as a full day (before today) is missed.
 */
object HabitStreakCalculator {
    private val DATE_FORMAT = DateTimeFormatter.ISO_LOCAL_DATE

    fun formatDateKey(date: LocalDate = LocalDate.now()): String = date.format(DATE_FORMAT)

    fun calculate(
        checkIns: Map<String, Int>,
        targetPerDay: Int,
        today: LocalDate = LocalDate.now()
    ): Pair<Int, Int> {
        val safeTarget = targetPerDay.coerceAtLeast(1)
        val completedDates = checkIns.entries
            .filter { it.value >= safeTarget }
            .mapNotNull { runCatching { LocalDate.parse(it.key, DATE_FORMAT) }.getOrNull() }
            .toSortedSet()

        if (completedDates.isEmpty()) return 0 to 0

        // Current streak: allow today to remain incomplete without breaking yesterday's active streak
        var currentStreak = 0
        var cursor = if (completedDates.contains(today)) today else today.minusDays(1)
        while (completedDates.contains(cursor)) {
            currentStreak++
            cursor = cursor.minusDays(1)
        }

        // Longest streak across all historical check-ins
        var longestStreak = currentStreak
        var running = 0
        var prev: LocalDate? = null
        for (date in completedDates) {
            running = if (prev != null && ChronoUnit.DAYS.between(prev, date) == 1L) {
                running + 1
            } else {
                1
            }
            if (running > longestStreak) longestStreak = running
            prev = date
        }

        return currentStreak to longestStreak
    }
}

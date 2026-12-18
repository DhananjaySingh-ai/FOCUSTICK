package com.focustick.app.domain

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters

data class ParsedTask(
    val title: String,
    val priority: Int = 0,
    val dueAtIso: String? = null,
    val durationMinutes: Int = 30,
    val recurrence: String = "none",
    val constantReminder: Boolean = false
)

/**
 * Mirrors packages/core/src/nlp.ts for TickTick-style natural-language task capture.
 */
object NlpTaskParser {
    private val PRIORITY_REGEX = Regex("""(?:^|\s)(!high|!urgent|!medium|!med|!low|!!!|!!|!)(?=\s|$)""", RegexOption.IGNORE_CASE)
    private val CONSTANT_REGEX = Regex("""(?:^|\s)(?:\*constant|!alarm)(?=\s|$)""", RegexOption.IGNORE_CASE)
    private val DURATION_REGEX = Regex("""(?:^|\s)(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins)\b""", RegexOption.IGNORE_CASE)
    private val TAG_REGEX = Regex("""(?:^|\s)#([a-zA-Z0-9_-]+)""")
    private val ISO_DATE_REGEX = Regex("""(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)""")
    private val TIME_REGEX = Regex("""(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s|$)""", RegexOption.IGNORE_CASE)

    private val WEEKDAY_MAP = mapOf(
        "sun" to DayOfWeek.SUNDAY, "sunday" to DayOfWeek.SUNDAY,
        "mon" to DayOfWeek.MONDAY, "monday" to DayOfWeek.MONDAY,
        "tue" to DayOfWeek.TUESDAY, "tuesday" to DayOfWeek.TUESDAY,
        "wed" to DayOfWeek.WEDNESDAY, "wednesday" to DayOfWeek.WEDNESDAY,
        "thu" to DayOfWeek.THURSDAY, "thursday" to DayOfWeek.THURSDAY,
        "fri" to DayOfWeek.FRIDAY, "friday" to DayOfWeek.FRIDAY,
        "sat" to DayOfWeek.SATURDAY, "saturday" to DayOfWeek.SATURDAY
    )

    fun parse(rawInput: String, today: LocalDate = LocalDate.now()): ParsedTask {
        var working = rawInput.trim()
        if (working.isEmpty()) return ParsedTask(title = "")

        var priority = 0
        var recurrence = "none"
        var durationMinutes = 30
        var constantReminder = false

        // Strip #tags cleanly
        working = TAG_REGEX.replace(working) { "" }

        // Priority
        PRIORITY_REGEX.find(working)?.let { m ->
            val token = m.groupValues[1].lowercase()
            priority = when (token) {
                "!high", "!urgent", "!!!" -> 3
                "!medium", "!med", "!!" -> 2
                else -> 1
            }
            working = working.replaceFirst(m.value, " ")
        }

        // Constant reminder
        if (CONSTANT_REGEX.containsMatchIn(working)) {
            constantReminder = true
            working = CONSTANT_REGEX.replace(working, " ")
        }

        // Duration
        DURATION_REGEX.find(working)?.let { m ->
            val value = m.groupValues[1].toDoubleOrNull() ?: 30.0
            val unit = m.groupValues[2].lowercase()
            val mins = if (unit.startsWith("h")) (value * 60).toInt() else value.toInt()
            durationMinutes = mins.coerceIn(5, 1440)
            working = working.replaceFirst(m.value, " ")
        }

        // Recurrence
        val recPatterns = listOf(
            Regex("""(?:^|\s)(?:every\s+day|daily)(?=\s|$)""", RegexOption.IGNORE_CASE) to "daily",
            Regex("""(?:^|\s)(?:every\s+weekday|weekdays)(?=\s|$)""", RegexOption.IGNORE_CASE) to "weekdays",
            Regex("""(?:^|\s)(?:every\s+week|weekly)(?=\s|$)""", RegexOption.IGNORE_CASE) to "weekly",
            Regex("""(?:^|\s)(?:every\s+month|monthly)(?=\s|$)""", RegexOption.IGNORE_CASE) to "monthly"
        )
        for ((re, rule) in recPatterns) {
            if (re.containsMatchIn(working)) {
                recurrence = rule
                working = re.replaceFirst(working, " ")
                break
            }
        }

        // Date
        var resolvedDate: LocalDate? = null
        val isoMatch = ISO_DATE_REGEX.find(working)
        if (isoMatch != null) {
            val parsed = runCatching { LocalDate.parse(isoMatch.groupValues[1]) }.getOrNull()
            if (parsed != null) {
                resolvedDate = parsed
                working = working.replaceFirst(isoMatch.value, " ")
            }
        } else if (Regex("""(?:^|\s)today(?=\s|$)""", RegexOption.IGNORE_CASE).containsMatchIn(working)) {
            resolvedDate = today
            working = Regex("""(?:^|\s)today(?=\s|$)""", RegexOption.IGNORE_CASE).replaceFirst(working, " ")
        } else if (Regex("""(?:^|\s)(?:tomorrow|tmr)(?=\s|$)""", RegexOption.IGNORE_CASE).containsMatchIn(working)) {
            resolvedDate = today.plusDays(1)
            working = Regex("""(?:^|\s)(?:tomorrow|tmr)(?=\s|$)""", RegexOption.IGNORE_CASE).replaceFirst(working, " ")
        } else {
            val dayRegex = Regex("""(?:^|\s)(?:next\s+)?(sunday|sun|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat)(?=\s|$)""", RegexOption.IGNORE_CASE)
            dayRegex.find(working)?.let { m ->
                val dow = WEEKDAY_MAP[m.groupValues[1].lowercase()]
                if (dow != null) {
                    resolvedDate = today.with(TemporalAdjusters.next(dow))
                    working = working.replaceFirst(m.value, " ")
                }
            }
        }

        // Time
        var resolvedTime: LocalTime? = null
        TIME_REGEX.find(working)?.let { m ->
            val hasColon = m.groupValues[2].isNotEmpty()
            val meridiem = m.groupValues[3].lowercase()
            val hasAt = m.value.contains("at ", ignoreCase = true)
            if (hasColon || meridiem.isNotEmpty() || hasAt) {
                var hours = m.groupValues[1].toIntOrNull() ?: -1
                val mins = m.groupValues[2].toIntOrNull() ?: 0
                val valid12 = meridiem.isEmpty() || hours in 1..12
                if (valid12) {
                    if (meridiem == "pm" && hours < 12) hours += 12
                    if (meridiem == "am" && hours == 12) hours = 0
                    if (hours in 0..23 && mins in 0..59) {
                        resolvedTime = LocalTime.of(hours, mins)
                        working = working.replaceFirst(m.value, " ")
                    }
                }
            }
        }

        val dueAtIso = if (resolvedDate != null || resolvedTime != null) {
            val d = resolvedDate ?: today
            val t = resolvedTime ?: LocalTime.of(9, 0)
            LocalDateTime.of(d, t).atZone(ZoneId.systemDefault()).toInstant().toString()
        } else {
            null
        }

        val title = working.replace(Regex("""\s+"""), " ").trim().ifEmpty { rawInput.trim() }

        return ParsedTask(
            title = title,
            priority = priority,
            dueAtIso = dueAtIso,
            durationMinutes = durationMinutes,
            recurrence = recurrence,
            constantReminder = constantReminder
        )
    }
}

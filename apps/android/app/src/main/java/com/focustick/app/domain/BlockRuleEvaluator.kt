package com.focustick.app.domain

import java.net.URI
import java.time.LocalDateTime
import java.time.LocalTime

/**
 * Pure block-rule matcher mirroring packages/core/src/blocker.ts (no Android dependencies).
 */
object BlockRuleEvaluator {
    fun extractHost(rawUrlOrDomain: String): String {
        val trimmed = rawUrlOrDomain.trim().lowercase()
        if (trimmed.isEmpty()) return ""
        val withScheme = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "https://$trimmed"
        }
        return runCatching {
            URI(withScheme).host?.removePrefix("www.") ?: trimmed.removePrefix("www.")
        }.getOrDefault(trimmed.substringBefore('/').removePrefix("www."))
    }

    fun matchesDomain(rawUrlOrDomain: String, ruleTarget: String): Boolean {
        val host = extractHost(rawUrlOrDomain)
        val pattern = extractHost(ruleTarget)
        if (host.isEmpty() || pattern.isEmpty()) return false
        return host == pattern || host.endsWith(".$pattern")
    }

    fun isWithinSchedule(rule: BlockRule, now: LocalDateTime = LocalDateTime.now()): Boolean {
        // DayOfWeek.value: Mon=1..Sun=7 -> convert to JS 0=Sun..6=Sat
        val dayIndex = now.dayOfWeek.value % 7
        if (rule.scheduleDays.isNotEmpty() && !rule.scheduleDays.contains(dayIndex)) return false

        val start = parseTime(rule.scheduleStart) ?: return false
        val end = parseTime(rule.scheduleEnd) ?: return false
        val current = now.toLocalTime()

        return if (!start.isAfter(end)) {
            !current.isBefore(start) && !current.isAfter(end)
        } else {
            // Overnight window e.g. 22:00 - 06:00
            !current.isBefore(start) || !current.isAfter(end)
        }
    }

    private fun parseTime(hhmm: String): LocalTime? {
        val parts = hhmm.split(":")
        if (parts.size != 2) return null
        val h = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        if (h !in 0..23 || m !in 0..59) return null
        return LocalTime.of(h, m)
    }

    fun shouldBlockBrowser(
        rules: List<BlockRule>,
        urlText: String,
        pageText: String,
        pomodoroActive: Boolean,
        now: LocalDateTime = LocalDateTime.now()
    ): BlockRule? {
        val lowerUrl = urlText.lowercase()
        val lowerPage = pageText.lowercase()

        for (rule in rules) {
            if (!rule.enabled) continue
            val modeActive = when (rule.mode) {
                BlockMode.ALWAYS -> true
                BlockMode.POMODORO_ONLY -> pomodoroActive
                BlockMode.SCHEDULE -> isWithinSchedule(rule, now)
                else -> true
            }
            if (!modeActive) continue

            val matched = when (rule.type) {
                BlockRuleType.WEBSITE -> rule.targets.any { it.isNotBlank() && matchesDomain(urlText, it) }
                BlockRuleType.KEYWORD, BlockRuleType.ADULT_CONTENT -> {
                    val hay = "$lowerUrl $lowerPage"
                    rule.targets.any { it.isNotBlank() && hay.contains(it.trim().lowercase()) }
                }
                else -> false
            }
            if (matched) return rule
        }
        return null
    }
}

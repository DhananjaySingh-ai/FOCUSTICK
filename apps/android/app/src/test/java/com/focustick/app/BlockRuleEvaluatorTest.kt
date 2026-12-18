package com.focustick.app

import com.focustick.app.domain.BlockMode
import com.focustick.app.domain.BlockRule
import com.focustick.app.domain.BlockRuleEvaluator
import com.focustick.app.domain.BlockRuleType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime

class BlockRuleEvaluatorTest {

    @Test
    fun matchesExactDomainAndSubdomainsWithoutFalsePositives() {
        assertTrue(BlockRuleEvaluator.matchesDomain("https://www.youtube.com/watch?v=123", "youtube.com"))
        assertTrue(BlockRuleEvaluator.matchesDomain("https://m.youtube.com/shorts/abc", "youtube.com"))
        assertFalse(BlockRuleEvaluator.matchesDomain("https://notyoutube.com/home", "youtube.com"))
        assertFalse(BlockRuleEvaluator.matchesDomain("https://example.com/?next=youtube.com", "youtube.com"))
    }

    @Test
    fun extractHostStripsSchemePathAndWww() {
        assertEquals("reddit.com", BlockRuleEvaluator.extractHost("https://www.reddit.com/r/kotlin"))
        assertEquals("x.com", BlockRuleEvaluator.extractHost("x.com/home"))
    }

    @Test
    fun scheduleSupportsOvernightWindow() {
        val rule = BlockRule(
            id = "r1",
            name = "Night lock",
            type = BlockRuleType.WEBSITE,
            targets = listOf("instagram.com"),
            mode = BlockMode.SCHEDULE,
            scheduleStart = "22:00",
            scheduleEnd = "06:00",
            scheduleDays = emptyList()
        )
        assertTrue(BlockRuleEvaluator.isWithinSchedule(rule, LocalDateTime.of(2026, 12, 18, 23, 30)))
        assertTrue(BlockRuleEvaluator.isWithinSchedule(rule, LocalDateTime.of(2026, 12, 18, 4, 15)))
        assertFalse(BlockRuleEvaluator.isWithinSchedule(rule, LocalDateTime.of(2026, 12, 18, 12, 0)))
    }

    @Test
    fun pomodoroOnlyRuleRespectsTimerState() {
        val rule = BlockRule(
            id = "r2",
            name = "Focus sites",
            type = BlockRuleType.WEBSITE,
            targets = listOf("reddit.com"),
            mode = BlockMode.POMODORO_ONLY
        )
        assertNull(
            BlockRuleEvaluator.shouldBlockBrowser(
                listOf(rule), "https://reddit.com", "", pomodoroActive = false
            )
        )
        assertNotNull(
            BlockRuleEvaluator.shouldBlockBrowser(
                listOf(rule), "https://reddit.com", "", pomodoroActive = true
            )
        )
    }

    @Test
    fun keywordRuleMatchesPageTextCaseInsensitively() {
        val rule = BlockRule(
            id = "r3",
            name = "Keywords",
            type = BlockRuleType.KEYWORD,
            targets = listOf("doomscroll"),
            mode = BlockMode.ALWAYS
        )
        assertNotNull(
            BlockRuleEvaluator.shouldBlockBrowser(
                listOf(rule), "https://example.com", "Time to DOOMSCROLL again", pomodoroActive = false
            )
        )
    }
}

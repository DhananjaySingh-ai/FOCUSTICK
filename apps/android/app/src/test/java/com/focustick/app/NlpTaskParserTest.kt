package com.focustick.app

import com.focustick.app.domain.NlpTaskParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class NlpTaskParserTest {
    private val baseDate = LocalDate.of(2026, 12, 18)

    @Test
    fun parsesPriorityDurationAndTomorrow() {
        val parsed = NlpTaskParser.parse("Study math !high 2h tomorrow", baseDate)
        assertEquals("Study math", parsed.title)
        assertEquals(3, parsed.priority)
        assertEquals(120, parsed.durationMinutes)
        assertNotNull(parsed.dueAtIso)
    }

    @Test
    fun parsesTagsRecurrenceAndConstantReminder() {
        val parsed = NlpTaskParser.parse("Review notes #school daily *constant", baseDate)
        assertEquals("Review notes", parsed.title)
        assertEquals("daily", parsed.recurrence)
        assertTrue(parsed.constantReminder)
    }

    @Test
    fun plainTaskLeavesDefaults() {
        val parsed = NlpTaskParser.parse("Buy groceries", baseDate)
        assertEquals("Buy groceries", parsed.title)
        assertEquals(0, parsed.priority)
        assertNull(parsed.dueAtIso)
        assertEquals(30, parsed.durationMinutes)
        assertEquals("none", parsed.recurrence)
    }

    @Test
    fun blankInputReturnsEmptyTitle() {
        assertEquals("", NlpTaskParser.parse("   ", baseDate).title)
    }
}

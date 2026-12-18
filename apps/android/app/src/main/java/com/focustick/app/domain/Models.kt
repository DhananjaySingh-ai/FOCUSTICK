package com.focustick.app.domain

enum class ThemeMode { SYSTEM, LIGHT, DARK, AMOLED }

enum class BlockRuleType { APP, WEBSITE, SHORTS_REELS, KEYWORD, ADULT_CONTENT }

enum class BlockMode { ALWAYS, SCHEDULE, DAILY_LIMIT, LAUNCH_LIMIT, GOAL_BASED, POMODORO_ONLY }

data class SubtaskItem(
    val id: String,
    val title: String,
    val done: Boolean = false
)

data class TaskItem(
    val id: String,
    val title: String,
    val notes: String = "",
    val priority: Int = 0,
    val dueAt: String? = null,
    val durationMinutes: Int = 30,
    val recurrence: String = "none",
    val constantReminder: Boolean = false,
    val subtasks: List<SubtaskItem> = emptyList(),
    val completedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
) {
    val isCompleted: Boolean get() = completedAt != null
}

data class HabitItem(
    val id: String,
    val name: String,
    val colorHex: String = "#7C5CFF",
    val targetPerDay: Int = 1,
    val reminderTime: String? = null,
    val createdAt: String = "",
    val archived: Boolean = false
)

data class HabitWithStats(
    val habit: HabitItem,
    val todayCount: Int,
    val currentStreak: Int,
    val longestStreak: Int,
    val recentCheckIns: Map<String, Int>
) {
    val completedToday: Boolean get() = todayCount >= habit.targetPerDay
}

data class FocusSession(
    val id: String,
    val taskId: String? = null,
    val taskTitle: String? = null,
    val workMinutes: Int = 25,
    val breakMinutes: Int = 5,
    val startedAt: Long = System.currentTimeMillis(),
    val endedAt: Long? = null,
    val completed: Boolean = false
)

data class BlockRule(
    val id: String,
    val name: String,
    val type: BlockRuleType,
    val targets: List<String>,
    val mode: BlockMode,
    val dailyLimitMinutes: Int = 15,
    val launchLimitCount: Int = 5,
    val scheduleStart: String = "09:00",
    val scheduleEnd: String = "17:00",
    val scheduleDays: List<Int> = listOf(1, 2, 3, 4, 5),
    val strictMode: Boolean = true,
    val enabled: Boolean = true,
    val createdAt: String = ""
)

data class AppUsageStat(
    val packageName: String,
    val minutesToday: Int,
    val launchesToday: Int,
    val blockedAttempts: Int = 0
)

data class AppSettings(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val dynamicColor: Boolean = false,
    val syncServerUrl: String = "http://127.0.0.1:47821",
    val pomodoroWorkMinutes: Int = 25,
    val pomodoroBreakMinutes: Int = 5,
    val onboardingCompleted: Boolean = false,
    val disclosureAccepted: Boolean = false,
    val strictModeActive: Boolean = false,
    val strictUnlockEpochMs: Long = 0L
) {
    fun isStrictLocked(nowMs: Long = System.currentTimeMillis()): Boolean {
        return strictModeActive && (strictUnlockEpochMs == 0L || nowMs < strictUnlockEpochMs)
    }
}

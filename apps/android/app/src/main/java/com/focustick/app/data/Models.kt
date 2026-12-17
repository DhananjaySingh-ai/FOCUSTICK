package com.focustick.app.data

data class TaskItem(
    val id: String,
    val title: String,
    val priority: Int = 0,
    val dueLabel: String = "Today",
    val recurrence: String = "none",
    val constantReminder: Boolean = false,
    val completed: Boolean = false
)

data class HabitItem(
    val id: String,
    val name: String,
    val streak: Int = 0,
    val completedToday: Boolean = false
)

enum class BlockRuleType { APP, WEBSITE, SHORTS_REELS, KEYWORD, ADULT_CONTENT }
enum class BlockMode { ALWAYS, SCHEDULE, DAILY_LIMIT, LAUNCH_LIMIT, GOAL_BASED, POMODORO_ONLY }

data class BlockRule(
    val id: String,
    val name: String,
    val type: BlockRuleType,
    val targets: List<String>,
    val mode: BlockMode,
    val dailyLimitMinutes: Int = 15,
    val launchLimitCount: Int = 5,
    val strictMode: Boolean = true,
    val enabled: Boolean = true
)

data class AppUsageStat(
    val packageName: String,
    val minutesToday: Int,
    val launchesToday: Int
)

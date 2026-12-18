package com.focustick.app.data.local

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "tasks")
data class TaskEntity(
    @PrimaryKey val id: String,
    val title: String,
    val notes: String,
    val priority: Int,
    val dueAt: String?,
    val durationMinutes: Int,
    val recurrence: String,
    val constantReminder: Boolean,
    val subtasksJson: String,
    val completedAt: String?,
    val createdAt: String,
    val updatedAt: String
)

@Entity(tableName = "habits")
data class HabitEntity(
    @PrimaryKey val id: String,
    val name: String,
    val colorHex: String,
    val targetPerDay: Int,
    val reminderTime: String?,
    val createdAt: String,
    val archived: Boolean
)

@Entity(
    tableName = "habit_checkins",
    primaryKeys = ["habitId", "dateKey"],
    foreignKeys = [
        ForeignKey(
            entity = HabitEntity::class,
            parentColumns = ["id"],
            childColumns = ["habitId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("habitId")]
)
data class HabitCheckInEntity(
    val habitId: String,
    val dateKey: String,
    val count: Int
)

@Entity(tableName = "focus_sessions")
data class FocusSessionEntity(
    @PrimaryKey val id: String,
    val taskId: String?,
    val taskTitle: String?,
    val workMinutes: Int,
    val breakMinutes: Int,
    val startedAt: Long,
    val endedAt: Long?,
    val completed: Boolean
)

@Entity(tableName = "block_rules")
data class BlockRuleEntity(
    @PrimaryKey val id: String,
    val name: String,
    val type: String,
    val targetsCsv: String,
    val mode: String,
    val dailyLimitMinutes: Int,
    val launchLimitCount: Int,
    val scheduleStart: String,
    val scheduleEnd: String,
    val scheduleDaysCsv: String,
    val strictMode: Boolean,
    val enabled: Boolean,
    val createdAt: String
)

@Entity(
    tableName = "usage_logs",
    primaryKeys = ["dateKey", "packageName"]
)
data class UsageLogEntity(
    val dateKey: String,
    val packageName: String,
    val minutesToday: Int,
    val launchesToday: Int,
    val blockedAttempts: Int,
    val updatedAt: Long
)

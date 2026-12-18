package com.focustick.app.data.repository

import com.focustick.app.data.local.BlockRuleDao
import com.focustick.app.data.local.BlockRuleEntity
import com.focustick.app.data.local.FocusSessionDao
import com.focustick.app.data.local.FocusSessionEntity
import com.focustick.app.data.local.HabitCheckInEntity
import com.focustick.app.data.local.HabitDao
import com.focustick.app.data.local.HabitEntity
import com.focustick.app.data.local.TaskDao
import com.focustick.app.data.local.TaskEntity
import com.focustick.app.data.local.UsageLogDao
import com.focustick.app.data.local.UsageLogEntity
import com.focustick.app.domain.AppUsageStat
import com.focustick.app.domain.BlockMode
import com.focustick.app.domain.BlockRule
import com.focustick.app.domain.BlockRuleType
import com.focustick.app.domain.FocusSession
import com.focustick.app.domain.HabitItem
import com.focustick.app.domain.HabitStreakCalculator
import com.focustick.app.domain.HabitWithStats
import com.focustick.app.domain.SubtaskItem
import com.focustick.app.domain.TaskItem
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

private fun encodeSubtasks(subtasks: List<SubtaskItem>): String {
    val arr = JSONArray()
    for (s in subtasks) {
        arr.put(JSONObject().apply {
            put("id", s.id)
            put("title", s.title)
            put("done", s.done)
        })
    }
    return arr.toString()
}

private fun decodeSubtasks(json: String): List<SubtaskItem> {
    if (json.isBlank()) return emptyList()
    return runCatching {
        val arr = JSONArray(json)
        List(arr.length()) { i ->
            val obj = arr.getJSONObject(i)
            SubtaskItem(
                id = obj.optString("id", UUID.randomUUID().toString()),
                title = obj.optString("title", ""),
                done = obj.optBoolean("done", false)
            )
        }
    }.getOrDefault(emptyList())
}

fun TaskEntity.toDomain(): TaskItem = TaskItem(
    id = id,
    title = title,
    notes = notes,
    priority = priority,
    dueAt = dueAt,
    durationMinutes = durationMinutes,
    recurrence = recurrence,
    constantReminder = constantReminder,
    subtasks = decodeSubtasks(subtasksJson),
    completedAt = completedAt,
    createdAt = createdAt,
    updatedAt = updatedAt
)

fun TaskItem.toEntity(): TaskEntity = TaskEntity(
    id = id,
    title = title,
    notes = notes,
    priority = priority,
    dueAt = dueAt,
    durationMinutes = durationMinutes,
    recurrence = recurrence,
    constantReminder = constantReminder,
    subtasksJson = encodeSubtasks(subtasks),
    completedAt = completedAt,
    createdAt = createdAt,
    updatedAt = updatedAt
)

fun HabitEntity.toDomain(): HabitItem = HabitItem(
    id = id,
    name = name,
    colorHex = colorHex,
    targetPerDay = targetPerDay,
    reminderTime = reminderTime,
    createdAt = createdAt,
    archived = archived
)

fun FocusSessionEntity.toDomain(): FocusSession = FocusSession(
    id = id,
    taskId = taskId,
    taskTitle = taskTitle,
    workMinutes = workMinutes,
    breakMinutes = breakMinutes,
    startedAt = startedAt,
    endedAt = endedAt,
    completed = completed
)

fun BlockRuleEntity.toDomain(): BlockRule = BlockRule(
    id = id,
    name = name,
    type = runCatching { BlockRuleType.valueOf(type) }.getOrDefault(BlockRuleType.APP),
    targets = targetsCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() },
    mode = runCatching { BlockMode.valueOf(mode) }.getOrDefault(BlockMode.ALWAYS),
    dailyLimitMinutes = dailyLimitMinutes,
    launchLimitCount = launchLimitCount,
    scheduleStart = scheduleStart,
    scheduleEnd = scheduleEnd,
    scheduleDays = scheduleDaysCsv.split(",").mapNotNull { it.trim().toIntOrNull() },
    strictMode = strictMode,
    enabled = enabled,
    createdAt = createdAt
)

fun BlockRule.toEntity(): BlockRuleEntity = BlockRuleEntity(
    id = id,
    name = name,
    type = type.name,
    targetsCsv = targets.joinToString(","),
    mode = mode.name,
    dailyLimitMinutes = dailyLimitMinutes,
    launchLimitCount = launchLimitCount,
    scheduleStart = scheduleStart,
    scheduleEnd = scheduleEnd,
    scheduleDaysCsv = scheduleDays.joinToString(","),
    strictMode = strictMode,
    enabled = enabled,
    createdAt = createdAt
)

class TaskRepository(private val dao: TaskDao) {
    val tasks: Flow<List<TaskItem>> = dao.observeAll().map { list -> list.map { it.toDomain() } }

    suspend fun getAll(): List<TaskItem> = dao.getAll().map { it.toDomain() }

    suspend fun addOrUpdate(task: TaskItem) {
        val now = Instant.now().toString()
        dao.upsert(
            task.copy(
                createdAt = task.createdAt.ifBlank { now },
                updatedAt = now
            ).toEntity()
        )
    }

    suspend fun toggleCompleted(id: String) {
        val existing = dao.getById(id) ?: return
        val now = Instant.now().toString()
        dao.update(
            existing.copy(
                completedAt = if (existing.completedAt == null) now else null,
                updatedAt = now
            )
        )
    }

    suspend fun delete(id: String) = dao.deleteById(id)

    suspend fun seedDefaultsIfEmpty() {
        if (dao.count() > 0) return
        val now = Instant.now().toString()
        dao.upsertAll(
            listOf(
                TaskEntity(
                    id = UUID.randomUUID().toString(),
                    title = "Review daily goals",
                    notes = "Pick your top 3 outcomes for today.",
                    priority = 2,
                    dueAt = now,
                    durationMinutes = 15,
                    recurrence = "none",
                    constantReminder = false,
                    subtasksJson = "[]",
                    completedAt = null,
                    createdAt = now,
                    updatedAt = now
                ),
                TaskEntity(
                    id = UUID.randomUUID().toString(),
                    title = "Deep work study block",
                    notes = "Silence notifications and start a Pomodoro session.",
                    priority = 3,
                    dueAt = now,
                    durationMinutes = 45,
                    recurrence = "none",
                    constantReminder = false,
                    subtasksJson = "[]",
                    completedAt = null,
                    createdAt = now,
                    updatedAt = now
                )
            )
        )
    }
}

class HabitRepository(private val dao: HabitDao) {
    val habitsWithStats: Flow<List<HabitWithStats>> =
        combine(dao.observeAll(), dao.observeAllCheckIns()) { habits, checkIns ->
            val today = LocalDate.now()
            val todayKey = HabitStreakCalculator.formatDateKey(today)
            val grouped = checkIns.groupBy { it.habitId }

            habits.map { entity ->
                val byDate = grouped[entity.id]?.associate { it.dateKey to it.count } ?: emptyMap()
                val (current, longest) = HabitStreakCalculator.calculate(byDate, entity.targetPerDay, today)
                HabitWithStats(
                    habit = entity.toDomain(),
                    todayCount = byDate[todayKey] ?: 0,
                    currentStreak = current,
                    longestStreak = longest,
                    recentCheckIns = byDate
                )
            }
        }

    suspend fun addHabit(name: String, targetPerDay: Int = 1, colorHex: String = "#7C5CFF", reminderTime: String? = null) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        dao.upsertHabit(
            HabitEntity(
                id = UUID.randomUUID().toString(),
                name = clean,
                colorHex = colorHex,
                targetPerDay = targetPerDay.coerceAtLeast(1),
                reminderTime = reminderTime,
                createdAt = Instant.now().toString(),
                archived = false
            )
        )
    }

    suspend fun adjustCheckIn(habitId: String, dateKey: String = HabitStreakCalculator.formatDateKey(), delta: Int = 1) {
        val existing = dao.getCheckIn(habitId, dateKey)?.count ?: 0
        val next = (existing + delta).coerceAtLeast(0)
        if (next == 0) {
            dao.deleteCheckIn(habitId, dateKey)
        } else {
            dao.upsertCheckIn(HabitCheckInEntity(habitId, dateKey, next))
        }
    }

    suspend fun deleteHabit(id: String) = dao.deleteById(id)

    suspend fun seedDefaultsIfEmpty() {
        if (dao.count() > 0) return
        val now = Instant.now().toString()
        dao.upsertHabit(
            HabitEntity(
                id = "default-deep-work",
                name = "Deep Work 60 min",
                colorHex = "#7C5CFF",
                targetPerDay = 1,
                reminderTime = "09:00",
                createdAt = now,
                archived = false
            )
        )
        dao.upsertHabit(
            HabitEntity(
                id = "default-no-shorts",
                name = "No Shorts / Reels",
                colorHex = "#2DD4BF",
                targetPerDay = 1,
                reminderTime = "12:00",
                createdAt = now,
                archived = false
            )
        )
    }
}

class FocusRepository(private val dao: FocusSessionDao) {
    val sessions: Flow<List<FocusSession>> =
        dao.observeRecent().map { list -> list.map { it.toDomain() } }

    suspend fun startSession(workMinutes: Int, breakMinutes: Int, taskId: String? = null, taskTitle: String? = null): FocusSession {
        val active = dao.getActive()
        if (active != null) {
            dao.finishSession(active.id, System.currentTimeMillis(), completed = false)
        }
        val session = FocusSessionEntity(
            id = UUID.randomUUID().toString(),
            taskId = taskId,
            taskTitle = taskTitle,
            workMinutes = workMinutes.coerceIn(1, 180),
            breakMinutes = breakMinutes.coerceIn(1, 60),
            startedAt = System.currentTimeMillis(),
            endedAt = null,
            completed = false
        )
        dao.upsert(session)
        return session.toDomain()
    }

    suspend fun finishSession(id: String, completed: Boolean) {
        dao.finishSession(id, System.currentTimeMillis(), completed)
    }

    suspend fun getActive(): FocusSession? = dao.getActive()?.toDomain()
}

class BlockRuleRepository(private val dao: BlockRuleDao) {
    val rules: Flow<List<BlockRule>> = dao.observeAll().map { list -> list.map { it.toDomain() } }

    suspend fun getAll(): List<BlockRule> = dao.getAll().map { it.toDomain() }

    suspend fun upsert(rule: BlockRule) = dao.upsert(rule.toEntity())

    suspend fun delete(id: String) = dao.deleteById(id)

    suspend fun seedDefaultsIfEmpty() {
        if (dao.count() > 0) return
        val now = Instant.now().toString()
        dao.upsert(
            BlockRuleEntity(
                id = "shorts",
                name = "Block YouTube Shorts & Instagram/FB Reels",
                type = BlockRuleType.SHORTS_REELS.name,
                targetsCsv = "youtube.com/shorts,instagram.com/reels,facebook.com/reel,tiktok.com",
                mode = BlockMode.ALWAYS.name,
                dailyLimitMinutes = 0,
                launchLimitCount = 0,
                scheduleStart = "09:00",
                scheduleEnd = "17:00",
                scheduleDaysCsv = "1,2,3,4,5",
                strictMode = true,
                enabled = true,
                createdAt = now
            )
        )
        dao.upsert(
            BlockRuleEntity(
                id = "social",
                name = "Limit Instagram 15m/day",
                type = BlockRuleType.APP.name,
                targetsCsv = "com.instagram.android",
                mode = BlockMode.DAILY_LIMIT.name,
                dailyLimitMinutes = 15,
                launchLimitCount = 5,
                scheduleStart = "09:00",
                scheduleEnd = "17:00",
                scheduleDaysCsv = "1,2,3,4,5",
                strictMode = true,
                enabled = true,
                createdAt = now
            )
        )
        dao.upsert(
            BlockRuleEntity(
                id = "adult",
                name = "Adult & Keyword Shield",
                type = BlockRuleType.ADULT_CONTENT.name,
                targetsCsv = "porn,xxx,pornhub,xvideos,onlyfans",
                mode = BlockMode.ALWAYS.name,
                dailyLimitMinutes = 0,
                launchLimitCount = 0,
                scheduleStart = "09:00",
                scheduleEnd = "17:00",
                scheduleDaysCsv = "0,1,2,3,4,5,6",
                strictMode = true,
                enabled = true,
                createdAt = now
            )
        )
    }
}

class UsageRepository(private val dao: UsageLogDao) {
    fun observeToday(): Flow<List<AppUsageStat>> {
        val todayKey = HabitStreakCalculator.formatDateKey()
        return dao.observeForDate(todayKey).map { list ->
            list.map {
                AppUsageStat(
                    packageName = it.packageName,
                    minutesToday = it.minutesToday,
                    launchesToday = it.launchesToday,
                    blockedAttempts = it.blockedAttempts
                )
            }
        }
    }

    suspend fun recordBlockedAttempt(packageName: String) {
        val todayKey = HabitStreakCalculator.formatDateKey()
        val existing = dao.get(todayKey, packageName)
        dao.upsert(
            UsageLogEntity(
                dateKey = todayKey,
                packageName = packageName,
                minutesToday = existing?.minutesToday ?: 0,
                launchesToday = existing?.launchesToday ?: 0,
                blockedAttempts = (existing?.blockedAttempts ?: 0) + 1,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun pruneOld(daysToKeep: Long = 30) {
        val cutoff = LocalDate.now().minusDays(daysToKeep)
        dao.pruneOlderThan(HabitStreakCalculator.formatDateKey(cutoff))
    }
}

sealed interface SyncResult {
    data class Success(val syncedTasks: Int) : SyncResult
    data class Error(val message: String) : SyncResult
}

class SyncRepository(private val taskRepository: TaskRepository) {
    suspend fun pullFromServer(serverUrl: String): SyncResult {
        var conn: HttpURLConnection? = null
        return try {
            val cleanUrl = serverUrl.trim().trimEnd('/')
            conn = (URL("$cleanUrl/api/snapshot").openConnection() as HttpURLConnection).apply {
                connectTimeout = 3000
                readTimeout = 3000
                requestMethod = "GET"
            }
            if (conn.responseCode != 200) {
                return SyncResult.Error("HTTP ${conn.responseCode}")
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val root = JSONObject(body)
            val taskArr = root.optJSONArray("tasks") ?: JSONArray()
            val localById = taskRepository.getAll().associateBy { it.id }
            val remoteById = mutableMapOf<String, TaskItem>()
            var pulled = 0
            for (i in 0 until taskArr.length()) {
                val obj = taskArr.getJSONObject(i)
                val id = obj.optString("id")
                if (id.isBlank()) continue
                val remote = TaskItem(
                    id = id,
                    title = obj.optString("title", "Untitled"),
                    notes = obj.optString("notes", ""),
                    priority = obj.optInt("priority", 0),
                    dueAt = if (obj.isNull("dueAt")) null else obj.optString("dueAt"),
                    durationMinutes = obj.optInt("durationMinutes", 30),
                    recurrence = obj.optString("recurrence", "none"),
                    constantReminder = obj.optBoolean("constantReminder", false),
                    completedAt = if (obj.isNull("completedAt")) null else obj.optString("completedAt"),
                    createdAt = obj.optString("createdAt", Instant.now().toString()),
                    updatedAt = obj.optString("updatedAt", Instant.now().toString())
                )
                remoteById[id] = remote
                val local = localById[id]
                if (local == null || remote.updatedAt >= local.updatedAt) {
                    taskRepository.addOrUpdate(remote)
                    pulled++
                }
            }
            // Push local tasks missing on server or strictly newer than remote
            var pushed = 0
            for (local in localById.values) {
                val remote = remoteById[local.id]
                if (remote == null || local.updatedAt > remote.updatedAt) {
                    if (pushTask(cleanUrl, local, existsRemotely = remote != null)) {
                        pushed++
                    }
                }
            }
            SyncResult.Success(pulled + pushed)
        } catch (e: Exception) {
            SyncResult.Error(e.message ?: "Offline")
        } finally {
            conn?.disconnect()
        }
    }

    private fun pushTask(baseUrl: String, task: TaskItem, existsRemotely: Boolean): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            val endpoint = if (existsRemotely) "$baseUrl/api/tasks/${task.id}" else "$baseUrl/api/tasks"
            val method = if (existsRemotely) "PATCH" else "POST"
            val payload = JSONObject().apply {
                put("title", task.title)
                put("notes", task.notes)
                put("priority", task.priority.coerceIn(0, 3))
                put("durationMinutes", task.durationMinutes.coerceIn(5, 1440))
                put("constantReminder", task.constantReminder)
                if (task.dueAt != null) put("dueAt", task.dueAt)
            }.toString()
            conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                connectTimeout = 3000
                readTimeout = 3000
                requestMethod = method
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            conn.outputStream.bufferedWriter().use { it.write(payload) }
            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }
}

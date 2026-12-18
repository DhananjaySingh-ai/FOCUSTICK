package com.focustick.app.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Shared local-first store with optional HTTP sync to the FocusTick desktop server.
 */
object FocusTickStore {
    private const val PREFS_NAME = "focustick_prefs"

    val tasks = CopyOnWriteArrayList(
        listOf(
            TaskItem(UUID.randomUUID().toString(), "Review daily goals", priority = 2, dueLabel = "Today"),
            TaskItem(UUID.randomUUID().toString(), "Deep work study block 45m", priority = 3, dueLabel = "Today")
        )
    )

    val habits = CopyOnWriteArrayList(
        listOf(
            HabitItem(UUID.randomUUID().toString(), "Deep Work 60 min", streak = 3, completedToday = false),
            HabitItem(UUID.randomUUID().toString(), "No Shorts/Reels", streak = 5, completedToday = true)
        )
    )

    val blockRules = CopyOnWriteArrayList(
        listOf(
        BlockRule(
            id = "shorts",
            name = "Block YouTube Shorts & Instagram/FB Reels",
            type = BlockRuleType.SHORTS_REELS,
            targets = listOf("youtube.com/shorts", "instagram.com/reels", "facebook.com/reel"),
            mode = BlockMode.ALWAYS,
            strictMode = true,
            enabled = true
        ),
        BlockRule(
            id = "social",
            name = "Limit Instagram 15m/day",
            type = BlockRuleType.APP,
            targets = listOf("com.instagram.android"),
            mode = BlockMode.DAILY_LIMIT,
            dailyLimitMinutes = 15,
            strictMode = true,
            enabled = true
        ),
        BlockRule(
            id = "adult",
            name = "Adult & Keyword Shield",
            type = BlockRuleType.ADULT_CONTENT,
            targets = listOf("porn", "xxx", "pornhub", "xvideos", "onlyfans"),
            mode = BlockMode.ALWAYS,
            strictMode = true,
            enabled = true
        )
        )
    )

    @Volatile
    var strictModeActive: Boolean = false

    @Volatile
    var strictUnlockEpochMs: Long = 0L

    @Volatile
    var pomodoroActive: Boolean = false

    @Volatile
    var syncServerUrl: String = "http://10.0.2.2:47821"

    fun isStrictLocked(): Boolean {
        return strictModeActive && (strictUnlockEpochMs == 0L || System.currentTimeMillis() < strictUnlockEpochMs)
    }

    fun persistStrictState(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean("strict_active", strictModeActive)
            .putLong("strict_until", strictUnlockEpochMs)
            .apply()
    }

    fun loadStrictState(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        strictModeActive = prefs.getBoolean("strict_active", false)
        strictUnlockEpochMs = prefs.getLong("strict_until", 0L)
    }

    fun syncFromDesktopServer(): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL("$syncServerUrl/api/snapshot").openConnection() as HttpURLConnection).apply {
                connectTimeout = 2500
                readTimeout = 2500
                requestMethod = "GET"
            }
            if (conn.responseCode != 200) return false
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val root = JSONObject(body)

            val taskArr: JSONArray = root.optJSONArray("tasks") ?: JSONArray()
            val nextTasks = mutableListOf<TaskItem>()
            for (i in 0 until taskArr.length()) {
                val obj = taskArr.getJSONObject(i)
                nextTasks.add(
                    TaskItem(
                        id = obj.optString("id"),
                        title = obj.optString("title"),
                        priority = obj.optInt("priority", 0),
                        dueLabel = obj.optString("dueAt", "Inbox").take(10),
                        recurrence = obj.optString("recurrence", "none"),
                        constantReminder = obj.optBoolean("constantReminder", false),
                        completed = !obj.isNull("completedAt")
                    )
                )
            }
            tasks.clear()
            tasks.addAll(nextTasks)
            true
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }
}

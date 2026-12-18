package com.focustick.app.blocker

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.focustick.app.domain.BlockMode
import com.focustick.app.domain.BlockRuleEvaluator
import com.focustick.app.domain.BlockRuleType
import com.focustick.app.service.FocusRuntimeState

class FocusAccessibilityService : AccessibilityService() {

    private var lastTriggerTime = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return

        val root = rootInActiveWindow

        // 1. Strict Mode Anti-Tamper Guard
        if (FocusRuntimeState.isStrictLocked() && (pkg == "com.android.settings" || pkg.contains("packageinstaller"))) {
            if (root != null && containsAnyText(root, listOf("FocusTick", "Accessibility", "Device admin"))) {
                enforceBlock("Strict Mode active: Settings tampering blocked", pkg)
                return
            }
        }

        val rules = FocusRuntimeState.blockRules

        // 2. Shorts & Reels Blocker
        val shortsRuleEnabled = rules.any { it.enabled && it.type == BlockRuleType.SHORTS_REELS }
        if (shortsRuleEnabled && root != null) {
            if (pkg == "com.google.android.youtube" && isViewingYouTubeShorts(root)) {
                enforceBlock("YouTube Shorts blocked by FocusTick", "YouTube Shorts")
                return
            }
            if (pkg == "com.instagram.android" && containsAnyViewId(root, listOf("clips_viewer", "reel_viewer"))) {
                enforceBlock("Instagram Reels blocked by FocusTick", "Instagram Reels")
                return
            }
            if (pkg == "com.facebook.katana" && containsAnyViewId(root, listOf("reel_viewer", "fb_shorts", "reels_viewer"))) {
                enforceBlock("Facebook Reels blocked by FocusTick", "Facebook Reels")
                return
            }
        }

        // 3. Browser URL (exact domain match) & Keyword (only scan page text when KEYWORD/ADULT rules exist)
        if (isBrowserPackage(pkg) && root != null) {
            val urlText = extractBrowserUrl(root) ?: ""
            val hasKeywordRules = rules.any {
                it.enabled && (it.type == BlockRuleType.KEYWORD || it.type == BlockRuleType.ADULT_CONTENT)
            }
            val pageText = if (hasKeywordRules) extractVisibleTextSample(root) else ""
            val matched = BlockRuleEvaluator.shouldBlockBrowser(
                rules = rules,
                urlText = urlText,
                pageText = pageText,
                pomodoroActive = FocusRuntimeState.pomodoroActive
            )
            if (matched != null) {
                enforceBlock("Blocked by ${matched.name}", urlText.ifBlank { pkg })
                return
            }
        }

        // 4. App Blocker
        val matchingAppRules = rules.filter {
            it.enabled && it.type == BlockRuleType.APP && it.targets.any { target -> pkg.equals(target, ignoreCase = true) }
        }
        if (matchingAppRules.isEmpty()) return

        val needsUsageStats = matchingAppRules.any {
            it.mode == BlockMode.DAILY_LIMIT || it.mode == BlockMode.LAUNCH_LIMIT
        }
        val usageMap = if (needsUsageStats) UsageStatsHelper.getTodayUsage(this) else emptyMap()
        for (rule in matchingAppRules) {
            val shouldBlock = when (rule.mode) {
                BlockMode.ALWAYS -> true
                BlockMode.POMODORO_ONLY -> FocusRuntimeState.pomodoroActive
                BlockMode.SCHEDULE -> BlockRuleEvaluator.isWithinSchedule(rule)
                BlockMode.DAILY_LIMIT -> (usageMap[pkg]?.minutesToday ?: 0) >= rule.dailyLimitMinutes
                BlockMode.LAUNCH_LIMIT -> (usageMap[pkg]?.launchesToday ?: 0) >= rule.launchLimitCount
                else -> false
            }

            if (shouldBlock) {
                enforceBlock("App blocked by ${rule.name}", pkg)
                return
            }
        }
    }

    override fun onInterrupt() = Unit

    private fun enforceBlock(reason: String, target: String) {
        val now = System.currentTimeMillis()
        if (now - lastTriggerTime < 900) return
        lastTriggerTime = now

        performGlobalAction(GLOBAL_ACTION_BACK)
        performGlobalAction(GLOBAL_ACTION_HOME)

        val intent = Intent(this, BlockOverlayActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("reason", reason)
            putExtra("target", target)
        }
        startActivity(intent)
    }

    private fun isBrowserPackage(pkg: String): Boolean {
        return pkg in setOf(
            "com.android.chrome",
            "com.microsoft.emmx",
            "org.mozilla.firefox",
            "com.brave.browser",
            "com.opera.browser"
        )
    }

    private fun isViewingYouTubeShorts(root: AccessibilityNodeInfo): Boolean {
        return containsAnyViewId(
            root,
            listOf("reel_watch_fragment_root", "reel_recycler", "shorts_player")
        )
    }

    private fun extractBrowserUrl(root: AccessibilityNodeInfo): String? {
        val ids = listOf(
            "com.android.chrome:id/url_bar",
            "com.microsoft.emmx:id/url_bar",
            "org.mozilla.firefox:id/mozac_browser_toolbar_url_view",
            "com.brave.browser:id/url_bar"
        )
        for (id in ids) {
            val nodes = root.findAccessibilityNodeInfosByViewId(id)
            if (!nodes.isNullOrEmpty()) {
                return nodes.first().text?.toString()
            }
        }
        return null
    }

    private fun containsAnyViewId(root: AccessibilityNodeInfo, fragments: List<String>): Boolean {
        val stack = ArrayDeque<AccessibilityNodeInfo>()
        stack.add(root)
        var visited = 0
        while (stack.isNotEmpty() && visited < 350) {
            val node = stack.removeFirst()
            visited++
            val vid = node.viewIdResourceName?.lowercase() ?: ""
            if (fragments.any { vid.contains(it.lowercase()) }) return true
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { stack.add(it) }
            }
        }
        return false
    }

    private fun containsAnyText(root: AccessibilityNodeInfo, needles: List<String>): Boolean {
        val sample = extractVisibleTextSample(root).lowercase()
        return needles.any { sample.contains(it.lowercase()) }
    }

    private fun extractVisibleTextSample(root: AccessibilityNodeInfo): String {
        val sb = StringBuilder()
        val stack = ArrayDeque<AccessibilityNodeInfo>()
        stack.add(root)
        var visited = 0
        while (stack.isNotEmpty() && visited < 250) {
            val node = stack.removeFirst()
            visited++
            node.text?.let { sb.append(it).append(' ') }
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { stack.add(it) }
            }
        }
        return sb.toString()
    }
}

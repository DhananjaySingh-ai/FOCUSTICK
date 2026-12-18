package com.focustick.app

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.focustick.app.ui.screens.onboarding.OnboardingScreen
import com.focustick.app.ui.theme.FocusTickTheme
import org.junit.Rule
import org.junit.Test

class FocusTickScreensTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun onboardingDisplaysFirstSlideAndActions() {
        composeRule.setContent {
            FocusTickTheme {
                OnboardingScreen(onFinish = {})
            }
        }
        composeRule.onNodeWithText("Capture Tasks Fast").assertIsDisplayed()
        composeRule.onNodeWithText("Skip").assertIsDisplayed()
        composeRule.onNodeWithText("Next").assertIsDisplayed()
    }
}

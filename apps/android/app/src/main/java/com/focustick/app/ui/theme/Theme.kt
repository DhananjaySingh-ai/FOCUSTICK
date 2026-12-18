package com.focustick.app.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.focustick.app.domain.ThemeMode

private val DarkColors = darkColorScheme(
    primary = AuroraViolet,
    onPrimary = Color.White,
    primaryContainer = AuroraVioletContainer,
    onPrimaryContainer = Color(0xFFE4DEFF),
    secondary = AuroraAqua,
    onSecondary = Color(0xFF062C2B),
    secondaryContainer = AuroraAquaContainer,
    onSecondaryContainer = Color(0xFFA7F3E8),
    tertiary = AuroraCoral,
    onTertiary = Color.White,
    error = AuroraCoral,
    onError = Color.White,
    errorContainer = AuroraCoralContainer,
    background = AuroraNavyBg,
    onBackground = AuroraTextPrimary,
    surface = AuroraNavySurface,
    onSurface = AuroraTextPrimary,
    surfaceVariant = AuroraNavySurfaceVariant,
    onSurfaceVariant = AuroraTextSecondary,
    outline = AuroraNavyOutline
)

private val AmoledColors = DarkColors.copy(
    background = Color.Black,
    surface = Color(0xFF0A0C12),
    surfaceVariant = Color(0xFF141824)
)

private val LightColors = lightColorScheme(
    primary = LightViolet,
    onPrimary = Color.White,
    secondary = LightAqua,
    onSecondary = Color.White,
    tertiary = LightCoral,
    error = LightCoral,
    background = LightBg,
    onBackground = LightTextPrimary,
    surface = LightSurface,
    onSurface = LightTextPrimary,
    surfaceVariant = LightSurfaceVariant,
    onSurfaceVariant = LightTextSecondary,
    outline = LightOutline
)

private val FocusTickShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun FocusTickTheme(
    themeMode: ThemeMode = ThemeMode.DARK,
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val useDark = when (themeMode) {
        ThemeMode.SYSTEM -> systemDark
        ThemeMode.LIGHT -> false
        ThemeMode.DARK, ThemeMode.AMOLED -> true
    }

    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (useDark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        themeMode == ThemeMode.AMOLED -> AmoledColors
        useDark -> DarkColors
        else -> LightColors
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = FocusTickTypography,
        shapes = FocusTickShapes,
        content = content
    )
}

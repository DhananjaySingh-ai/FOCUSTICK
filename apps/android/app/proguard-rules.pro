# FocusTick R8 / ProGuard rules

# Keep Room database & entities
-keep class * extends androidx.room.RoomDatabase
-keep @androidx.room.Entity class *
-dontwarn androidx.room.paging.**

# Keep Android components referenced by Manifest
-keep public class com.focustick.app.FocusTickApp
-keep public class com.focustick.app.ui.MainActivity
-keep public class com.focustick.app.blocker.BlockOverlayActivity
-keep public class com.focustick.app.blocker.FocusAccessibilityService
-keep public class com.focustick.app.blocker.StrictDeviceAdminReceiver
-keep public class com.focustick.app.alarm.StrictAlarmActivity
-keep public class com.focustick.app.alarm.AlarmReceiver
-keep public class com.focustick.app.alarm.BootReceiver
-keep public class com.focustick.app.service.PomodoroService

# Keep domain models for reflection/JSON mapping
-keep class com.focustick.app.domain.** { *; }

# Keep kotlinx coroutines & DataStore
-dontwarn kotlinx.coroutines.**
-keepclassmembers class * extends androidx.datastore.preferences.protobuf.GeneratedMessageLite {
    <fields>;
}

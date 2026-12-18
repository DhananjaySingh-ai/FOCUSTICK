package com.focustick.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        TaskEntity::class,
        HabitEntity::class,
        HabitCheckInEntity::class,
        FocusSessionEntity::class,
        BlockRuleEntity::class,
        UsageLogEntity::class,
    ],
    version = 1,
    exportSchema = false
)
abstract class FocusTickDatabase : RoomDatabase() {
    abstract fun taskDao(): TaskDao
    abstract fun habitDao(): HabitDao
    abstract fun focusSessionDao(): FocusSessionDao
    abstract fun blockRuleDao(): BlockRuleDao
    abstract fun usageLogDao(): UsageLogDao

    companion object {
        @Volatile
        private var instance: FocusTickDatabase? = null

        fun getInstance(context: Context): FocusTickDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    FocusTickDatabase::class.java,
                    "focustick.db"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                    .also { instance = it }
            }
        }
    }
}

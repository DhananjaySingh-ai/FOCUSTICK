package com.focustick.app

import android.app.Application
import com.focustick.app.di.AppContainer

class FocusTickApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}

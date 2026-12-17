package com.focustick.app.blocker

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import com.focustick.app.data.FocusTickStore

class StrictDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        FocusTickStore.loadStrictState(context)
        return if (FocusTickStore.isStrictLocked()) {
            "Strict Mode is currently active in FocusTick. Device Admin removal is locked."
        } else {
            "Deactivating FocusTick Strict Mode protection."
        }
    }
}

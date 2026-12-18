package com.focustick.app.blocker

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import com.focustick.app.R
import com.focustick.app.service.FocusRuntimeState

class StrictDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return if (FocusRuntimeState.isStrictLocked()) {
            context.getString(R.string.device_admin_locked_msg)
        } else {
            context.getString(R.string.device_admin_disabled_msg)
        }
    }
}

package al.traininghub.app.wear

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

object Perms {
    /** Leja e ritmit të zemrës: BODY_SENSORS deri te Wear OS 5, READ_HEART_RATE nga Wear OS 6 (API 36). */
    val heart: String =
        if (Build.VERSION.SDK_INT >= 36) "android.permission.health.READ_HEART_RATE" else Manifest.permission.BODY_SENSORS

    fun hasHeart(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, heart) == PackageManager.PERMISSION_GRANTED

    /** Lejet që kërkohen së bashku herën e parë (njoftimi i shërbimit kërkon POST_NOTIFICATIONS nga API 33). */
    fun toRequest(): Array<String> =
        if (Build.VERSION.SDK_INT >= 33) arrayOf(heart, Manifest.permission.POST_NOTIFICATIONS) else arrayOf(heart)
}

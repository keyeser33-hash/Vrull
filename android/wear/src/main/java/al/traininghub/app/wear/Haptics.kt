package al.traininghub.app.wear

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

object Haptics {
    private fun vibrator(context: Context): Vibrator? =
        if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }

    private fun pattern(context: Context, timings: LongArray) {
        val v = vibrator(context) ?: return
        // Përdorimi "njoftim", që Android 13+ ta lejojë dridhjen nga një shërbim në plan të parë.
        val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()
        @Suppress("DEPRECATION")
        v.vibrate(VibrationEffect.createWaveform(timings, -1), attrs)
    }

    /** Fundi i pushimit: dy dridhje të gjata. */
    fun restEnd(context: Context) = pattern(context, longArrayOf(0, 400, 150, 400))

    /** "Provo në orë" nga telefoni: një dridhje e shkurtër. */
    fun ping(context: Context) = pattern(context, longArrayOf(0, 200))
}

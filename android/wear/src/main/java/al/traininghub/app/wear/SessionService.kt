package al.traininghub.app.wear

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel

/**
 * Shërbimi në plan të parë gjatë seancës (tipi `health`): mban ritmin e zemrës, aktivitetin e vazhdueshëm te fytyra e
 * orës dhe dridhjen në fund të pushimit, edhe kur ekrani fiket. Niset kur vjen një seancë dhe mbyllet kur DataItem fshihet.
 */
class SessionService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var heart: HeartRate? = null
    private var ongoing: OngoingActivity? = null
    private var shownStatus = ""
    private var wakeLock: PowerManager.WakeLock? = null
    private var scheduledFor = -1L
    private var buzzedFor = -1L
    private val listener: () -> Unit = { handler.post { refresh() } }
    private val staleCheck = Runnable {
        if (WatchStore.isStale()) stopSelf() else scheduleStaleCheck()
    }
    private val buzz = Runnable {
        buzzedFor = scheduledFor
        Haptics.restEnd(this)
        releaseWakeLock()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        if (!startInForeground()) {
            // Sistemi s'e lejoi (nisje nga sfondi pa leje, ose leja e sensorëve u hoq): pa shërbim, njoftimi i telefonit kalon.
            Bridging.setRestExcluded(this, false)
            stopSelf()
            return
        }
        running = true
        Bridging.setRestExcluded(this, true)
        heart = HeartRate(this, scope).also { it.start() }
        WatchStore.addListener(listener)
        refresh()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_NOT_STICKY

    override fun onDestroy() {
        // Pa shërbim ora s'dridhet vetë: njoftimi i telefonit duhet të kalojë (V130).
        val wasRunning = running
        running = false
        if (wasRunning) Bridging.setRestExcluded(this, false)
        WatchStore.removeListener(listener)
        handler.removeCallbacks(buzz)
        handler.removeCallbacks(staleCheck)
        releaseWakeLock()
        heart?.stop()
        scope.cancel()
        super.onDestroy()
    }

    /** True kur shërbimi në plan të parë u nis me sukses; false kur e refuzoi sistemi. */
    private fun startInForeground(): Boolean {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.channel_session), NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val status = statusText()
        val builder = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_ongoing)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(status)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
        ongoing = OngoingActivity.Builder(applicationContext, NOTIFICATION_ID, builder)
            .setStaticIcon(R.drawable.ic_ongoing)
            .setTouchIntent(open)
            .setStatus(statusOf(status))
            .build()
            .also { it.apply(applicationContext) }
        shownStatus = status
        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
        return try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, builder.build(), type)
            true
        } catch (e: SecurityException) {
            // Leja e sensorëve mungon për tipin `health`.
            false
        } catch (e: IllegalStateException) {
            // ForegroundServiceStartNotAllowedException (API 31+) trashëgon nga IllegalStateException: nisja nga sfondi.
            false
        }
    }

    private fun statusOf(text: String): Status =
        Status.Builder().addTemplate("#t#").addPart("t", Status.TextPart(text)).build()

    private fun statusText(): String = WatchStore.read { st ->
        val s = st.session
        when {
            s == null -> getString(R.string.app_name)
            st.screen(System.currentTimeMillis()) == Screen.REST -> s.texts.rest
            s.step != null -> s.step.title
            s.done -> s.doneTitle
            else -> s.texts.waiting
        }
    }

    private fun refresh() {
        if (!WatchStore.hasSession()) {
            stopSelf()
            return
        }
        val status = statusText()
        if (status != shownStatus) {
            shownStatus = status
            ongoing?.update(applicationContext, statusOf(status))
        }
        scheduleRestBuzz(WatchStore.read { it.session?.rest?.endsAt })
        // Seancë e re me shërbimin ende të gjallë: mostrat e vjetra mbyllen me seancën e tyre, matja nis me id-në e re.
        val id = WatchStore.read { it.session?.sessionId }
        if (id != null && heart?.sessionId != null && heart?.sessionId != id) {
            heart?.stop()
            heart = HeartRate(this, scope).also { it.start() }
        }
        heart?.syncMeasure()
        scheduleStaleCheck()
    }

    /**
     * Seanca e harruar: telefoni s'ka ndryshuar gjendjen për 3 orë, ndaj ndalen ExerciseClient dhe shërbimi (ekrani mund të
     * tregojë ende seancën). Kur vjen një gjendje e re, WatchListenerService e rinis shërbimin.
     */
    private fun scheduleStaleCheck() {
        handler.removeCallbacks(staleCheck)
        val left = WatchStore.read { it.staleInMs(System.currentTimeMillis()) } ?: return
        handler.postDelayed(staleCheck, left + 1_000L)
    }

    /** Dridhja në fund të pushimit: Handler me wake lock me afat, që punon edhe kur ekrani fiket. */
    private fun scheduleRestBuzz(endsAt: Long?) {
        if (endsAt == scheduledFor) return
        handler.removeCallbacks(buzz)
        releaseWakeLock()
        scheduledFor = endsAt ?: -1L
        if (endsAt == null || endsAt == buzzedFor) return
        val delay = endsAt - System.currentTimeMillis()
        if (delay <= 0) return
        val pm = getSystemService(PowerManager::class.java)
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vrull:rest").also { it.acquire(delay + 3_000L) }
        handler.postDelayed(buzz, delay)
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    companion object {
        private const val CHANNEL = "session"
        private const val NOTIFICATION_ID = 1

        /**
         * Niset kur ka seancë të gjallë (jo të harruar) dhe leje për sensorët (tipi `health` e kërkon); mbyllet kur seanca u
         * mbyll ose u harrua. Nisja nga sfondi mund të refuzohet nga sistemi: atëherë shërbimi niset kur hapet app-i.
         */
        fun sync(context: Context) {
            val intent = Intent(context, SessionService::class.java)
            if (WatchStore.hasSession() && !WatchStore.isStale()) {
                if (!Perms.hasHeart(context)) return
                try {
                    ContextCompat.startForegroundService(context, intent)
                } catch (e: SecurityException) {
                    // Nisja e refuzuar: njoftimi i telefonit mbetet i vetmi paralajmërim.
                    Bridging.setRestExcluded(context, false)
                } catch (e: IllegalStateException) {
                    // ForegroundServiceStartNotAllowedException: nisja në sfond e refuzuar.
                    Bridging.setRestExcluded(context, false)
                }
            } else {
                context.stopService(intent)
            }
        }

        /** Shërbimi punon në këtë proces (vendos përjashtimin e etiketës `rest` te [Bridging]). */
        @Volatile
        var running = false
            private set
    }
}

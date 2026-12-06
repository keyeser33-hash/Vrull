package al.traininghub.app.wear

import android.content.Context
import androidx.concurrent.futures.await
import androidx.health.services.client.ExerciseUpdateCallback
import androidx.health.services.client.HealthServices
import androidx.health.services.client.MeasureCallback
import androidx.health.services.client.data.Availability
import androidx.health.services.client.data.DataPointContainer
import androidx.health.services.client.data.DataType
import androidx.health.services.client.data.DeltaDataType
import androidx.health.services.client.data.ExerciseConfig
import androidx.health.services.client.data.ExerciseLapSummary
import androidx.health.services.client.data.ExerciseTrackedStatus
import androidx.health.services.client.data.ExerciseType
import androidx.health.services.client.data.ExerciseUpdate
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * Ritmi i zemrës gjatë seancës (V131). Rruga e parë: ExerciseClient (forcë, vetëm HEART_RATE_BPM), që mat edhe kur
 * dora ulet. Nëse një app tjetër (p.sh. Samsung Health) ka stërvitje të hapur, nuk e ndalim: matet me MeasureClient,
 * vetëm kur aktiviteti është i dukshëm. Mostrat mblidhen në dritare 5 s ([HeartWindows]) dhe dërgohen te telefoni çdo ~10 s.
 * `sessionId` ruhet kur nis matja: mostrat i përkasin asaj seance edhe kur DataItem fshihet (WatchStore bëhet bosh).
 */
class HeartRate(private val context: Context, private val scope: CoroutineScope) {
    /** Seanca për të cilën nisi matja (null = s'ka nisur). */
    var sessionId: String? = null
        private set

    private val client = HealthServices.getClient(context)
    private val windows = HeartWindows()
    private var job: Job? = null
    private var ownsExercise = false
    private var measureMode = false
    private var measuring = false

    private val exerciseCallback = object : ExerciseUpdateCallback {
        override fun onExerciseUpdateReceived(update: ExerciseUpdate) {
            // Mostra vijnë menjëherë pas matjes: ora e marrjes mjafton (sekonda), pa llogaritur kohën e nisjes së sistemit.
            update.latestMetrics.getData(DataType.HEART_RATE_BPM).forEach { add(it.value) }
            if (update.exerciseStateInfo.state.isEnded) ownsExercise = false
        }

        override fun onLapSummaryReceived(lapSummary: ExerciseLapSummary) {}
        override fun onRegistered() {}
        override fun onRegistrationFailed(throwable: Throwable) {}
        override fun onAvailabilityChanged(dataType: DataType<*, *>, availability: Availability) {}
    }

    private val measureCallback = object : MeasureCallback {
        override fun onAvailabilityChanged(dataType: DeltaDataType<*, *>, availability: Availability) {}

        override fun onDataReceived(data: DataPointContainer) {
            data.getData(DataType.HEART_RATE_BPM).forEach { add(it.value) }
        }
    }

    private fun add(bpm: Double) {
        if (bpm <= 0.0) return
        WatchStore.lastBpm = bpm.roundToInt()
        windows.add(System.currentTimeMillis(), bpm)
    }

    fun start() {
        if (!Perms.hasHeart(context)) return
        sessionId = WatchStore.read { it.session?.sessionId }
        job = scope.launch {
            try {
                startExercise()
            } catch (e: Exception) {
                // Health Services s'është në dispozicion ose e refuzoi: seanca vazhdon pa zemër.
            }
            syncMeasure()
            while (isActive) {
                delay(SEND_EVERY_MS)
                flush()
            }
        }
    }

    private suspend fun startExercise() {
        val exercise = client.exerciseClient
        val info = exercise.getCurrentExerciseInfoAsync().await()
        when (info.exerciseTrackedStatus) {
            ExerciseTrackedStatus.OTHER_APP_IN_PROGRESS -> {
                // Stërvitja e tjetrit nuk preket: vetëm MeasureClient, kur ekrani është i hapur.
                measureMode = true
            }
            ExerciseTrackedStatus.OWNED_EXERCISE_IN_PROGRESS -> {
                exercise.setUpdateCallback(exerciseCallback)
                ownsExercise = true
            }
            else -> {
                exercise.setUpdateCallback(exerciseCallback)
                val supported = exercise.getCapabilitiesAsync().await().supportedExerciseTypes
                val type = if (ExerciseType.STRENGTH_TRAINING in supported) ExerciseType.STRENGTH_TRAINING else ExerciseType.WORKOUT
                exercise.startExerciseAsync(
                    ExerciseConfig(
                        exerciseType = type,
                        dataTypes = setOf(DataType.HEART_RATE_BPM),
                        isAutoPauseAndResumeEnabled = false,
                        isGpsEnabled = false,
                    ),
                ).await()
                ownsExercise = true
            }
        }
    }

    /** MeasureClient vetëm në modalitetin "app tjetër" dhe vetëm kur aktiviteti është i dukshëm. */
    fun syncMeasure() {
        val want = measureMode && WatchStore.visible
        try {
            if (want && !measuring) {
                client.measureClient.registerMeasureCallback(DataType.HEART_RATE_BPM, measureCallback)
                measuring = true
            } else if (!want && measuring) {
                client.measureClient.unregisterMeasureCallbackAsync(DataType.HEART_RATE_BPM, measureCallback)
                measuring = false
            }
        } catch (e: Exception) {
            measuring = false
        }
    }

    private suspend fun flush() {
        val id = sessionId ?: return
        val batch = windows.pending(System.currentTimeMillis())
        if (batch.isEmpty()) return
        // Mesazhet kanë kufi madhësie: dërgohet me copa, dhe ndalet te e para që dështon.
        for (chunk in batch.chunked(CHUNK)) {
            if (!PhoneLink.sendHeartRate(context, id, chunk)) return
            windows.ack(chunk.size)
        }
    }

    /** Seanca u mbyllë: mbaron stërvitja jonë (jo ajo e tjetrit) dhe lirohet matja. */
    fun stop() {
        job?.cancel()
        // Mostrat e fundit (edhe dritarja e hapur) shkojnë me seancën e matjes, jo me atë që ka WatchStore tani.
        val id = sessionId
        if (id != null) {
            val rest = windows.drainAll()
            if (rest.isNotEmpty()) PhoneLink.sendHeartRateLater(context, id, rest)
        }
        try {
            if (ownsExercise) {
                client.exerciseClient.endExerciseAsync()
                ownsExercise = false
            }
            client.exerciseClient.clearUpdateCallbackAsync(exerciseCallback)
            if (measuring) client.measureClient.unregisterMeasureCallbackAsync(DataType.HEART_RATE_BPM, measureCallback)
        } catch (e: Exception) {
            // Shërbimi po mbyllet; Health Services e mbyll vetë stërvitjen kur humbet klienti.
        }
        measuring = false
    }

    private companion object {
        const val SEND_EVERY_MS = 10_000L
        const val CHUNK = 400
    }
}

package al.traininghub.app

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.result.ActivityResultCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.annotation.RequiresApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.Bridge
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException

/**
 * Gjithë kodi që prek Health Connect (`androidx.health.connect:connect-client`) dhe `java.time`, për HealthConnectPlugin
 * (V125, V126; docs/research/health-connect.md). Biblioteka kërkon Android 8 (API 26), ndërsa app-i nis nga API 24
 * (`tools:overrideLibrary` te manifesti): plugin-i e krijon këtë klasë vetëm nga API 26, dhe vetë plugin-i nuk ka asnjë
 * metodë me tipe të Health Connect ose `java.time`, sepse Capacitor i lexon metodat e tij me refleksion edhe në Android 7.
 * Kohët vijnë dhe shkojnë si çaste ISO në UTC me milisekonda, si `toISOString()` i JS-it.
 */
@RequiresApi(Build.VERSION_CODES.O)
internal class HealthConnectAccess(private val context: Context) {

    private val client: HealthConnectClient by lazy { HealthConnectClient.getOrCreate(context) }
    private val iso: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)

    /** Katër lejet e Vrullit, me çelësat e `HealthPermissions` te JS-i, dhe asnjë tjetër. */
    private val permissions: Map<String, String> = linkedMapOf(
        "steps" to HealthPermission.getReadPermission(StepsRecord::class),
        "sleep" to HealthPermission.getReadPermission(SleepSessionRecord::class),
        "restingHeartRate" to HealthPermission.getReadPermission(RestingHeartRateRecord::class),
        "writeExercise" to HealthPermission.getWritePermission(ExerciseSessionRecord::class),
    )

    /**
     * Si `HealthStatus` te JS-i. Në Android 9–13 `getSdkStatus` jep "duhet përditësuar" edhe kur app-i Health Connect
     * mungon fare; paketa e tij (e dukshme me `<queries>`) i dallon.
     */
    fun status(): String =
        when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> if (providerInstalled()) "update_required" else "not_installed"
            else -> "unsupported"
        }

    @Suppress("DEPRECATION")
    private fun providerInstalled(): Boolean =
        try {
            context.packageManager.getPackageInfo(PROVIDER, 0)
            true
        } catch (e: PackageManager.NameNotFoundException) {
            false
        }

    /** Dialogu i lejeve; regjistrohet te `load()` i plugin-it, para se aktiviteti të nisë. */
    fun registerPermissionRequest(bridge: Bridge, onResult: () -> Unit): ActivityResultLauncher<Set<String>> =
        bridge.registerForActivityResult(
            PermissionController.createRequestPermissionResultContract(),
            ActivityResultCallback<Set<String>> { onResult() },
        )

    fun launchPermissionRequest(launcher: ActivityResultLauncher<Set<String>>) {
        launcher.launch(permissions.values.toSet())
    }

    suspend fun granted(): JSObject {
        val granted = client.permissionController.getGrantedPermissions()
        val result = JSObject()
        for ((key, permission) in permissions) result.put(key, granted.contains(permission))
        return result
    }

    /** Hapat e intervalit, të mbledhur nga Health Connect (pa dyfishimet e burimeve të ndryshme). */
    suspend fun steps(start: String?, end: String?): Long {
        val response = client.aggregate(AggregateRequest(metrics = setOf(StepsRecord.COUNT_TOTAL), timeRangeFilter = range(start, end)))
        return response[StepsRecord.COUNT_TOTAL] ?: 0L
    }

    suspend fun sleep(start: String?, end: String?): JSArray {
        val filter = range(start, end)
        val sessions = JSArray()
        var token: String? = null
        do {
            val response = client.readRecords(ReadRecordsRequest(recordType = SleepSessionRecord::class, timeRangeFilter = filter, pageToken = token))
            for (record in response.records) {
                val session = JSObject()
                session.put("start", iso.format(record.startTime))
                session.put("end", iso.format(record.endTime))
                sessions.put(session)
            }
            token = response.pageToken
        } while (!token.isNullOrEmpty())
        return sessions
    }

    suspend fun restingHeartRate(start: String?, end: String?): JSArray {
        val filter = range(start, end)
        val samples = JSArray()
        var token: String? = null
        do {
            val response = client.readRecords(ReadRecordsRequest(recordType = RestingHeartRateRecord::class, timeRangeFilter = filter, pageToken = token))
            for (record in response.records) {
                val sample = JSObject()
                sample.put("time", iso.format(record.time))
                sample.put("bpm", record.beatsPerMinute)
                samples.put(sample)
            }
            token = response.pageToken
        } while (!token.isNullOrEmpty())
        return samples
    }

    /**
     * Një stërvitje si ExerciseSession. `clientRecordId` = id-ja e seancës ose e kardios: Health Connect mban një rresht
     * për të, dhe versioni më i lartë fiton, ndaj ora e shkrimit si version e bën çdo ndryshim përditësim.
     */
    suspend fun writeExercise(id: String, type: String, title: String?, start: String?, end: String?) {
        val from = instant(start)
        val to = instant(end)
        if (!to.isAfter(from)) throw IllegalArgumentException("Stërvitja mbaron para se të fillojë")
        val zone = ZoneId.systemDefault().rules
        val record = ExerciseSessionRecord(
            startTime = from,
            startZoneOffset = zone.getOffset(from),
            endTime = to,
            endZoneOffset = zone.getOffset(to),
            metadata = Metadata.manualEntry(clientRecordId = id, clientRecordVersion = System.currentTimeMillis()),
            exerciseType = exerciseType(type),
            title = title?.takeIf { it.isNotBlank() },
        )
        client.insertRecords(listOf(record))
    }

    /** Fshin ExerciseSession-in e shkruar me atë `clientRecordId`; me lejen e shkrimit (SecurityException pa të). */
    suspend fun deleteExercise(id: String) {
        client.deleteRecords(ExerciseSessionRecord::class, emptyList(), listOf(id))
    }

    /** Cilësimet e Health Connect, nga më e sakta: lejet e Vrullit (Android 14+), faqja e Health Connect, të dhënat. */
    fun settingsIntents(): List<Intent> {
        val intents = mutableListOf<Intent>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            intents.add(Intent(ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName))
        }
        intents.add(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        intents.add(HealthConnectClient.getHealthConnectManageDataIntent(context))
        return intents
    }

    private fun instant(value: String?): Instant {
        if (value == null) throw IllegalArgumentException("Mungon koha")
        return try {
            Instant.parse(value)
        } catch (e: DateTimeParseException) {
            throw IllegalArgumentException("Kohë e pavlefshme: $value")
        }
    }

    private fun range(start: String?, end: String?): TimeRangeFilter {
        val from = instant(start)
        val to = instant(end)
        if (!to.isAfter(from)) throw IllegalArgumentException("Intervali mbaron para se të fillojë")
        return TimeRangeFilter.between(from, to)
    }

    /** Llojet e `HealthExerciseType` te JS-i. Health Connect 1.1 nuk ka litar: shkon si "tjetër", me emrin si titull. */
    private fun exerciseType(type: String): Int =
        when (type) {
            "strength" -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
            "walking" -> ExerciseSessionRecord.EXERCISE_TYPE_WALKING
            "running" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
            "biking" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING
            "elliptical" -> ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL
            "rowing" -> ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE
            "swimming" -> ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL
            "stairs" -> ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING
            "hiking" -> ExerciseSessionRecord.EXERCISE_TYPE_HIKING
            else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
        }

    companion object {
        /** Paketa e app-it Health Connect në Android 9–13 (te `<queries>` i manifestit). */
        const val PROVIDER = "com.google.android.apps.healthdata"

        /** `HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS` (API 34), si tekst që build-i të mos varet nga API-ja. */
        private const val ACTION_MANAGE_HEALTH_PERMISSIONS = "android.health.connect.action.MANAGE_HEALTH_PERMISSIONS"
    }
}

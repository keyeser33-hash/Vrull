package al.traininghub.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Ura me Health Connect (V125, V126; SPEC §0.3n; src/health/plugin.ts, me të njëjtat metoda). Lexon hapat, gjumin dhe
 * zemrën në qetësi, dhe shkruan (e fshin) stërvitjet si ExerciseSession; lejet janë vetëm këto katër (manifesti). Çdo metodë e
 * kontrollon Health Connect para se ta prekë: nën Android 8 (API 26) ose kur `getSdkStatus` nuk është gati, `status`
 * jep "unsupported", "not_installed" ose "update_required", lejet dalin të gjitha false, dhe leximet/shkrimi refuzohen me
 * atë status si kod (si plugin-i i rremë i provave). Leje që mungon: kodi "permission".
 *
 * Klasat e Health Connect dhe `java.time` jetojnë vetëm te HealthConnectAccess: Capacitor i lexon metodat e kësaj klase
 * me refleksion (edhe ato private) në çdo Android, dhe një tip që mungon në Android 7 do ta rrëzonte nisjen.
 *
 * Arsyeja e lejeve: Health Connect hap MainActivity përmes dy activity-alias-eve (manifesti); `handleOnNewIntent` i jep
 * JS-it ngjarjen "rationale", e ruajtur deri sa JS-i të dëgjojë, dhe app-i hap Cilësimet › Privatësia.
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** Null nën API 26: atje Health Connect nuk ekziston dhe biblioteka nuk preket kurrë. */
    private var access: HealthConnectAccess? = null
    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null

    /** Kërkesa e lejeve që pret dialogun; një në një kohë (një e re zgjidh të vjetrën). */
    @Volatile
    private var permissionCall: PluginCall? = null

    override fun load() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val created = HealthConnectAccess(context)
        access = created
        // ActivityResultLauncher regjistrohet këtu, në onCreate të aktivitetit, para se ai të nisë.
        permissionLauncher = created.registerPermissionRequest(bridge) { onPermissionResult() }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val result = JSObject()
        result.put("status", currentStatus())
        call.resolve(result)
    }

    @PluginMethod
    fun permissions(call: PluginCall) {
        if (currentStatus() != AVAILABLE) {
            call.resolve(noPermissions())
            return
        }
        withHealth(call) { call.resolve(it.granted()) }
    }

    /** Dialogu i Health Connect me katër lejet; kthen lejet pas tij. Pas dy refuzimeve Android nuk e tregon më. */
    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val launcher = permissionLauncher
        val current = access
        if (launcher == null || current == null || currentStatus() != AVAILABLE) {
            call.resolve(noPermissions())
            return
        }
        // Kërkesa e vjetër mund të mos mbyllet kurrë (aktiviteti u rikrijua, ose `singleTask` e mbylli dialogun): zgjidhet me
        // lejet e tanishme dhe kërkesa e re vazhdon, në vend që çdo kërkesë tjetër të kthehej BUSY.
        val previous = synchronized(this) {
            val old = permissionCall
            permissionCall = call
            old
        }
        if (previous != null) withHealth(previous) { previous.resolve(it.granted()) }
        activity.runOnUiThread {
            try {
                current.launchPermissionRequest(launcher)
            } catch (e: RuntimeException) {
                // Pa dialog (p.sh. Health Connect u çaktivizua ndërkohë): kthehen lejet e tanishme.
                onPermissionResult()
            }
        }
    }

    /** Dialogu u mbyll: lejet lexohen sërish nga Health Connect, që të jenë ato të vërtetat edhe pas një refuzimi. */
    private fun onPermissionResult() {
        val call = synchronized(this) {
            val pending = permissionCall
            permissionCall = null
            pending
        } ?: return
        withHealth(call) { call.resolve(it.granted()) }
    }

    /** Cilësimet e Health Connect për Vrull: atje jepen lejet kur dialogu nuk del më, dhe atje hiqen ("Shkëpute"). */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val current = access
        if (current == null) {
            call.reject(UNSUPPORTED, UNSUPPORTED)
            return
        }
        val intents = current.settingsIntents()
        activity.runOnUiThread {
            if (startFirst(intents)) call.resolve() else call.reject("Cilësimet e Health Connect nuk u hapën", "SETTINGS")
        }
    }

    /** Health Connect te Play (Android 9–13, kur mungon ose duhet përditësuar), me faqen e Play-t si rrugë e dytë. */
    @PluginMethod
    fun openInstall(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            call.reject(UNSUPPORTED, UNSUPPORTED)
            return
        }
        val provider = HealthConnectAccess.PROVIDER
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$provider&url=healthconnect%3A%2F%2Fonboarding"))
            .setPackage("com.android.vending")
            .putExtra("overlay", true)
            .putExtra("callerId", context.packageName)
        val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$provider"))
        activity.runOnUiThread {
            if (startFirst(listOf(market, web))) call.resolve() else call.reject("Play nuk u hap", "INSTALL")
        }
    }

    @PluginMethod
    fun readSteps(call: PluginCall) {
        withHealth(call) {
            val result = JSObject()
            result.put("steps", it.steps(call.getString("start"), call.getString("end")))
            call.resolve(result)
        }
    }

    @PluginMethod
    fun readSleep(call: PluginCall) {
        withHealth(call) {
            val result = JSObject()
            result.put("sessions", it.sleep(call.getString("start"), call.getString("end")))
            call.resolve(result)
        }
    }

    @PluginMethod
    fun readRestingHeartRate(call: PluginCall) {
        withHealth(call) {
            val result = JSObject()
            result.put("samples", it.restingHeartRate(call.getString("start"), call.getString("end")))
            call.resolve(result)
        }
    }

    /** Një stërvitje (`clientRecordId` = id): e njëjta id përditëson rreshtin e shkruar më parë. */
    @PluginMethod
    fun writeExercise(call: PluginCall) {
        val id = call.getString("id")
        val type = call.getString("type")
        if (id.isNullOrBlank() || type.isNullOrBlank()) {
            call.reject("Mungon stërvitja", "INVALID")
            return
        }
        withHealth(call) {
            it.writeExercise(id, type, call.getString("title"), call.getString("start"), call.getString("end"))
            call.resolve()
        }
    }

    /** Fshin ExerciseSession-in me atë `clientRecordId` (kardio e fshirë); një id që s'ekziston nuk është gabim. */
    @PluginMethod
    fun deleteExercise(call: PluginCall) {
        val id = call.getString("id")
        if (id.isNullOrBlank()) {
            call.reject("Mungon id-ja e stërvitjes", "INVALID")
            return
        }
        withHealth(call) {
            it.deleteExercise(id)
            call.resolve()
        }
    }

    /** Hapja nga aktiviteti i arsyes (edhe intent-i i nisjes vjen këtu, nga BridgeActivity.onCreate). */
    override fun handleOnNewIntent(intent: Intent) {
        val action = intent.action ?: return
        val rationale = action == ACTION_SHOW_PERMISSIONS_RATIONALE ||
            (action == ACTION_VIEW_PERMISSION_USAGE && intent.hasCategory(CATEGORY_HEALTH_PERMISSIONS))
        if (!rationale) return
        // Një rikrijim i aktivitetit nuk e hap faqen përsëri.
        intent.action = Intent.ACTION_MAIN
        notifyListeners(EVENT_RATIONALE, JSObject(), true)
    }

    private fun currentStatus(): String {
        val current = access ?: return UNSUPPORTED
        return try {
            current.status()
        } catch (e: RuntimeException) {
            UNSUPPORTED
        }
    }

    /** Puna me Health Connect në sfond; çdo rrugë mbaron me resolve ose reject. */
    private fun withHealth(call: PluginCall, block: suspend (HealthConnectAccess) -> Unit) {
        val current = access
        val status = currentStatus()
        if (current == null || status != AVAILABLE) {
            call.reject(status, status)
            return
        }
        scope.launch {
            try {
                block(current)
            } catch (e: CancellationException) {
                throw e
            } catch (e: SecurityException) {
                call.reject(PERMISSION, PERMISSION)
            } catch (e: IllegalArgumentException) {
                call.reject(e.message ?: "Vlerë e pavlefshme", "INVALID")
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect nuk u përgjigj", "HEALTH", e)
            }
        }
    }

    private fun startFirst(intents: List<Intent>): Boolean {
        for (intent in intents) {
            try {
                activity.startActivity(intent)
                return true
            } catch (e: ActivityNotFoundException) {
                // Provohet hyrja tjetër.
            } catch (e: SecurityException) {
                // Provohet hyrja tjetër.
            }
        }
        return false
    }

    private fun noPermissions(): JSObject {
        val result = JSObject()
        for (key in PERMISSION_KEYS) result.put(key, false)
        return result
    }

    companion object {
        private const val AVAILABLE = "available"
        private const val UNSUPPORTED = "unsupported"
        private const val PERMISSION = "permission"
        private const val EVENT_RATIONALE = "rationale"
        private val PERMISSION_KEYS = listOf("steps", "sleep", "restingHeartRate", "writeExercise")

        /** Health Connect deri në Android 13: lidhja e privatësisë te dialogu i lejeve. */
        private const val ACTION_SHOW_PERMISSIONS_RATIONALE = "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"

        /** Android 14+: "Përdorimi i lejeve" i Health Connect (`Intent.ACTION_VIEW_PERMISSION_USAGE`, API 29). */
        private const val ACTION_VIEW_PERMISSION_USAGE = "android.intent.action.VIEW_PERMISSION_USAGE"
        private const val CATEGORY_HEALTH_PERMISSIONS = "android.intent.category.HEALTH_PERMISSIONS"
    }
}

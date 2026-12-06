package al.traininghub.app

import android.content.Context
import android.net.Uri
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import org.json.JSONArray
import org.json.JSONObject

/**
 * Ura telefon ↔ orë me Wearable Data Layer (V129–V131, SPEC §0.3o, docs/research/wear-os-phone.md). Të gjitha tipet e Play
 * Services jetojnë këtu, jo te nënshkrimet e `WatchPlugin` (Capacitor reflekton edhe metodat private). Asnjë thirrje nuk
 * bllokon: `Task` me callback. Pa Play Services çdo metodë ose nuk bën asgjë, ose jep "unsupported".
 *
 * Gjendja e seancës shkon te ora si DataItem `/vrull/session` (çelësi `json`, urgjent) dhe fshihet kur seanca mbyllet.
 * Mostrat e zemrës që vijnë nga ora ruhen te SharedPreferences `vrull_hr`, sipas seancës, deri sa JS-i i lexon (`WatchPlugin`).
 */
object WatchBridge {

    const val PATH_SESSION = "/vrull/session"
    const val PATH_ACTION = "/vrull/action"
    const val PATH_HR = "/vrull/hr"
    const val PATH_HELLO = "/vrull/hello"
    const val PATH_PING = "/vrull/ping"
    const val CAPABILITY_WATCH = "vrull_watch"

    const val CONNECTED = "connected"
    const val NO_APP = "no_app"
    const val NO_WATCH = "no_watch"
    const val UNSUPPORTED = "unsupported"

    /** Kufiri i mostrave për seancë: të vjetrat hidhen (~8 orë me një mostër çdo 10 s). */
    const val MAX_SAMPLES = 3000

    private const val HR_PREFS = "vrull_hr"
    private const val WATCH_PREFS = "vrull_watch"
    private const val KEY_VERSION = "version"
    private val HR_LOCK = Any()

    private fun available(context: Context): Boolean =
        try {
            GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
        } catch (e: Throwable) {
            false
        }

    // ---- Seanca drejt orës ----

    /** Dërgon gjendjen (JSON i marrëveshjes) si DataItem urgjent; `null` fshin DataItem-in (seanca u mbyll). Nuk hedh gabim. */
    fun publish(context: Context, json: JSONObject?) {
        try {
            if (!available(context)) return
            val client = Wearable.getDataClient(context)
            if (json == null) {
                val uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(PATH_SESSION).build()
                client.deleteDataItems(uri)
                return
            }
            val request = PutDataMapRequest.create(PATH_SESSION)
            request.dataMap.putString("json", json.toString())
            client.putDataItem(request.asPutDataRequest().setUrgent())
        } catch (e: Throwable) {
            // Ora është e padobishme pa Play Services ose pa lidhje: seanca te telefoni vazhdon.
        }
    }

    // ---- Gjendja dhe prova ----

    /** `callback(state, watchVersion)`; thirret një herë, nga një thread i Play Services. */
    fun status(context: Context, callback: (String, String?) -> Unit) {
        if (!available(context)) {
            callback(UNSUPPORTED, null)
            return
        }
        try {
            Wearable.getCapabilityClient(context)
                .getCapability(CAPABILITY_WATCH, CapabilityClient.FILTER_REACHABLE)
                .addOnSuccessListener { info ->
                    if (info.nodes.isNotEmpty()) {
                        callback(CONNECTED, watchVersion(context))
                    } else {
                        Wearable.getNodeClient(context).connectedNodes
                            .addOnSuccessListener { nodes -> callback(if (nodes.isEmpty()) NO_WATCH else NO_APP, null) }
                            .addOnFailureListener { callback(UNSUPPORTED, null) }
                    }
                }
                .addOnFailureListener { callback(UNSUPPORTED, null) }
        } catch (e: Throwable) {
            callback(UNSUPPORTED, null)
        }
    }

    /** `/vrull/ping` te çdo orë me app-in; `callback(true)` kur u dërgua të paktën një. */
    fun ping(context: Context, callback: (Boolean) -> Unit) {
        if (!available(context)) {
            callback(false)
            return
        }
        try {
            Wearable.getCapabilityClient(context)
                .getCapability(CAPABILITY_WATCH, CapabilityClient.FILTER_REACHABLE)
                .addOnSuccessListener { info ->
                    val nodes = info.nodes.toList()
                    if (nodes.isEmpty()) {
                        callback(false)
                        return@addOnSuccessListener
                    }
                    val messages = Wearable.getMessageClient(context)
                    var pending = nodes.size
                    var sent = false
                    for (node in nodes) {
                        messages.sendMessage(node.id, PATH_PING, ByteArray(0))
                            .addOnSuccessListener { sent = true }
                            .addOnCompleteListener {
                                pending -= 1
                                if (pending == 0) callback(sent)
                            }
                    }
                }
                .addOnFailureListener { callback(false) }
        } catch (e: Throwable) {
            callback(false)
        }
    }

    // ---- Versioni i orës (`/vrull/hello`) ----

    fun saveWatchVersion(context: Context, version: String) {
        context.getSharedPreferences(WATCH_PREFS, Context.MODE_PRIVATE).edit().putString(KEY_VERSION, version).apply()
    }

    private fun watchVersion(context: Context): String? =
        context.getSharedPreferences(WATCH_PREFS, Context.MODE_PRIVATE).getString(KEY_VERSION, null)?.takeIf { it.isNotBlank() }

    // ---- Mostrat e zemrës (`/vrull/hr`) ----

    /** Shton mostrat `[[ms, bpm], …]` të seancës; kufi `MAX_SAMPLES`; seancat e tjera pastrohen (një seancë e hapur në një kohë). */
    fun appendSamples(context: Context, sessionId: String, samples: JSONArray) {
        if (sessionId.isEmpty() || samples.length() == 0) return
        // Një paketë e vonuar e seancës së mbyllur nuk duhet t'i rikrijojë mostrat dhe as t'i fshijë ato të seancës aktive.
        if (sessionId != SessionNotifier.activeSessionId(context)) return
        synchronized(HR_LOCK) {
            val prefs = context.getSharedPreferences(HR_PREFS, Context.MODE_PRIVATE)
            val editor = prefs.edit()
            for (key in prefs.all.keys) if (key != sessionId) editor.remove(key)
            val all = readArray(prefs.getString(sessionId, null))
            for (i in 0 until samples.length()) {
                val sample = samples.optJSONArray(i) ?: continue
                if (sample.length() >= 2) all.put(JSONArray().put(sample.optLong(0)).put(sample.optInt(1)))
            }
            val kept = if (all.length() > MAX_SAMPLES) {
                val recent = JSONArray()
                for (i in all.length() - MAX_SAMPLES until all.length()) recent.put(all.opt(i))
                recent
            } else {
                all
            }
            editor.putString(sessionId, kept.toString()).apply()
        }
    }

    fun samples(context: Context, sessionId: String): JSONArray =
        synchronized(HR_LOCK) {
            readArray(context.getSharedPreferences(HR_PREFS, Context.MODE_PRIVATE).getString(sessionId, null))
        }

    fun clearSamples(context: Context, sessionId: String) {
        synchronized(HR_LOCK) {
            context.getSharedPreferences(HR_PREFS, Context.MODE_PRIVATE).edit().remove(sessionId).apply()
        }
    }

    /** Llogaria u fshi ose dolën: mostrat dhe versioni i orës pastrohen. */
    fun clearAll(context: Context) {
        synchronized(HR_LOCK) {
            context.getSharedPreferences(HR_PREFS, Context.MODE_PRIVATE).edit().clear().apply()
        }
        context.getSharedPreferences(WATCH_PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }

    private fun readArray(json: String?): JSONArray =
        try {
            if (json == null) JSONArray() else JSONArray(json)
        } catch (e: Exception) {
            JSONArray()
        }
}

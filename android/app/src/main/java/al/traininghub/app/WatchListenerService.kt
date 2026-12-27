package al.traininghub.app

import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService
import org.json.JSONObject

/**
 * Mesazhet nga ora (V130, V131; SPEC §0.3o), edhe kur procesi është vrarë: Play Services e nis shërbimin për çdo mesazh me
 * shtegun `/vrull/…` (manifesti). `/vrull/action` shkon në të njëjtën radhë me prekjet e njoftimit (`SessionNotifier`), ndaj
 * telefoni e zbaton një herë; `/vrull/hr` ruan mostrat dhe njofton plugin-in kur është gjallë; `/vrull/hello` ruan versionin.
 * Shërbimi punon në një thread të Play Services, jo te kryesori.
 */
class WatchListenerService : WearableListenerService() {

    override fun onMessageReceived(event: MessageEvent) {
        try {
            val body = JSONObject(String(event.data, Charsets.UTF_8))
            when (event.path) {
                WatchBridge.PATH_ACTION -> onAction(body)
                WatchBridge.PATH_HR -> onHeartRate(body)
                WatchBridge.PATH_HELLO -> body.optString("version").takeIf { it.isNotBlank() }?.let { WatchBridge.saveWatchVersion(applicationContext, it) }
                else -> Unit
            }
        } catch (e: Exception) {
            // Një mesazh i prishur nuk ndalon asgjë.
        }
    }

    private fun onAction(body: JSONObject) {
        val key = body.optString("key")
        // Procesi mund të ketë nisur nga ky mesazh, pa WebView: rreshti i muzikës regjistrohet këtu, si te SessionActionReceiver.
        SessionMusic.install()
        when (body.optString("type")) {
            "save" -> if (key.isNotEmpty()) SessionNotifier.onWatchSave(applicationContext, key, body.optLong("at", 0L))
            "lower" -> if (key.isNotEmpty()) SessionNotifier.onAdjust(applicationContext, key, -1)
            "raise" -> if (key.isNotEmpty()) SessionNotifier.onAdjust(applicationContext, key, 1)
            "skipRest" -> SessionNotifier.onSkipRest(applicationContext, body.optLong("endsAt", 0L))
            else -> Unit
        }
    }

    private fun onHeartRate(body: JSONObject) {
        val sessionId = body.optString("sessionId")
        val samples = body.optJSONArray("samples") ?: return
        if (sessionId.isEmpty() || samples.length() == 0) return
        WatchBridge.appendSamples(applicationContext, sessionId, samples)
        val last = samples.optJSONArray(samples.length() - 1) ?: return
        WatchPlugin.emitHeartRate(last.optInt(1), last.optLong(0))
    }
}

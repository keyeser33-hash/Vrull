package al.traininghub.app

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Ura e orës me JS-in (V129–V132; src/watch/plugin.ts). Punën e bën `WatchBridge`; këtu vetëm përcillen thirrjet. Pa Play
 * Services `status` jep "unsupported" dhe `ping` refuzohet; çdo `PluginCall` zgjidhet ose refuzohet. Asnjë tip i Play
 * Services nuk del te nënshkrimet e kësaj klase (Capacitor reflekton edhe metodat private).
 *
 * Ngjarja `heartRate` { bpm, at } niset kur vjen një mostër e re nga ora dhe JS-i jeton; mostrat e plota ruhen te
 * `WatchBridge` (SharedPreferences) edhe kur JS-i s'është aty, dhe JS-i i merr me `heartRate({ sessionId })` në mbyllje.
 */
@CapacitorPlugin(name = "Watch")
class WatchPlugin : Plugin() {

    override fun load() {
        instance = this
    }

    override fun handleOnDestroy() {
        if (instance === this) instance = null
    }

    @PluginMethod
    fun status(call: PluginCall) {
        WatchBridge.status(context) { state, version ->
            val result = JSObject()
            result.put("state", state)
            result.put("watchVersion", version)
            call.resolve(result)
        }
    }

    @PluginMethod
    fun ping(call: PluginCall) {
        WatchBridge.ping(context) { sent ->
            if (sent) call.resolve() else call.reject("Ora nuk u arrit", "NO_WATCH")
        }
    }

    @PluginMethod
    fun heartRate(call: PluginCall) {
        val sessionId = call.getString("sessionId")
        if (sessionId.isNullOrBlank()) {
            call.reject("Mungon seanca", "INVALID")
            return
        }
        val result = JSObject()
        result.put("samples", JSArray(WatchBridge.samples(context, sessionId).toString()))
        call.resolve(result)
    }

    @PluginMethod
    fun clearHeartRate(call: PluginCall) {
        val sessionId = call.getString("sessionId")
        if (sessionId.isNullOrBlank()) {
            call.reject("Mungon seanca", "INVALID")
            return
        }
        WatchBridge.clearSamples(context, sessionId)
        call.resolve()
    }

    @PluginMethod
    fun clearAll(call: PluginCall) {
        WatchBridge.clearAll(context)
        call.resolve()
    }

    companion object {
        @Volatile
        private var instance: WatchPlugin? = null

        /** Një mostër e re nga ora: JS-i e merr kur është gjallë. */
        fun emitHeartRate(bpm: Int, at: Long) {
            val plugin = instance ?: return
            val sample = JSObject()
            sample.put("bpm", bpm)
            sample.put("at", at)
            plugin.notifyListeners("heartRate", sample)
        }
    }
}

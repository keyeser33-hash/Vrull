package al.traininghub.app.wear

import android.content.Context
import android.net.Uri
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

/** Ura me telefonin (Data Layer): mesazhet nga ora dhe leximi i gjendjes. Çdo dështim kthen false, asnjëherë përjashtim. */
object PhoneLink {
    const val SESSION_PATH = "/vrull/session"
    private const val PHONE_CAPABILITY = "vrull_phone"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val flushLock = Mutex()

    /** Nyjat e telefonit që arrihen tani (aftësia `vrull_phone`). */
    private suspend fun phoneNodes(context: Context): List<String> = try {
        Wearable.getCapabilityClient(context)
            .getCapability(PHONE_CAPABILITY, CapabilityClient.FILTER_REACHABLE)
            .await()
            .nodes
            .map { it.id }
    } catch (e: Exception) {
        emptyList()
    }

    suspend fun send(context: Context, path: String, json: String): Boolean {
        val ids = phoneNodes(context)
        var sent = false
        for (id in ids) {
            try {
                Wearable.getMessageClient(context).sendMessage(id, path, json.toByteArray(Charsets.UTF_8)).await()
                sent = true
            } catch (e: Exception) {
                // Nyja u shkëput mes kërkesës dhe dërgimit: provohet më vonë nga radha.
            }
        }
        return sent
    }

    /** Prekja e orës: hyn në radhë dhe dërgohet menjëherë kur telefoni arrihet. */
    fun act(context: Context, action: WatchAction) {
        val app = context.applicationContext
        WatchStore.queue.add(action)
        scope.launch { flushQueue(app) }
    }

    /** Dërgon prekjet që prisnin; ndalon te e para që dështon. */
    fun flush(context: Context) {
        val app = context.applicationContext
        scope.launch { flushQueue(app) }
    }

    private suspend fun flushQueue(context: Context) = flushLock.withLock {
        while (true) {
            val action = WatchStore.queue.peek() ?: return@withLock
            if (!send(context, "/vrull/action", action.toJson())) return@withLock
            WatchStore.queue.pop()
        }
    }

    fun hello(context: Context) {
        val app = context.applicationContext
        scope.launch {
            val version = try {
                app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: ""
            } catch (e: Exception) {
                ""
            }
            send(app, "/vrull/hello", JSONObject().put("version", version).toString())
        }
    }

    /** Mostrat e zemrës: true kur u dërguan. */
    suspend fun sendHeartRate(context: Context, sessionId: String, samples: List<Pair<Long, Int>>): Boolean {
        val arr = org.json.JSONArray()
        samples.forEach { arr.put(org.json.JSONArray().put(it.first).put(it.second)) }
        val body = JSONObject().put("sessionId", sessionId).put("samples", arr)
        return send(context, "/vrull/hr", body.toString())
    }

    /** Rilexon DataItem-in e seancës (kur hapet app-i ose niset shërbimi pa ngjarje): e vërteta është te Data Layer. */
    fun refresh(context: Context, onDone: () -> Unit = {}) {
        val app = context.applicationContext
        scope.launch {
            try {
                val uri = Uri.Builder().scheme("wear").path(SESSION_PATH).build()
                val buffer = Wearable.getDataClient(app).getDataItems(uri).await()
                try {
                    var json: String? = null
                    for (item in buffer) {
                        json = DataMapItem.fromDataItem(item).dataMap.getString("json")
                    }
                    WatchStore.setSession(json)
                } finally {
                    buffer.release()
                }
            } catch (e: Exception) {
                // Pa Play services ose pa telefon: mbetet gjendja që kemi.
            }
            onDone()
        }
    }
}

package al.traininghub.app.wear

import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService

/** Merr nga Data Layer ndryshimet e `/vrull/session` dhe mesazhin `/vrull/ping` (dridhje e shkurtër). */
class WatchListenerService : WearableListenerService() {
    override fun onCreate() {
        super.onCreate()
        // Proces i ri (p.sh. i zgjuar nga telefoni): përjashtimi i etiketës `rest` ndjek shërbimin e vërtetë.
        Bridging.sync(this)
    }

    override fun onDataChanged(dataEvents: DataEventBuffer) {
        var touched = false
        for (event in dataEvents) {
            if (event.dataItem.uri.path != PhoneLink.SESSION_PATH) continue
            touched = true
            if (event.type == DataEvent.TYPE_DELETED) {
                WatchStore.setSession(null)
            } else {
                WatchStore.setSession(DataMapItem.fromDataItem(event.dataItem).dataMap.getString("json"))
            }
        }
        if (touched) {
            // Gjendja e parë pas nisjes së procesit: telefoni merr versionin e orës (nëse s'e ka marrë te onResume).
            PhoneLink.helloOnce(this)
            SessionService.sync(this)
            // Telefoni arrihet: dërgohen prekjet që prisnin.
            PhoneLink.flush(this)
        }
    }

    override fun onMessageReceived(messageEvent: MessageEvent) {
        if (messageEvent.path == "/vrull/ping") Haptics.ping(this)
    }
}

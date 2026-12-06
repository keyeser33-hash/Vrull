package al.traininghub.app.wear

import android.content.Context
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager

object Bridging {
    /** Etiketa që telefoni i vë njoftimit "Pushimi mbaroi" (`setBridgeTag("rest")`). */
    const val REST_TAG = "rest"

    /**
     * Ora e dridh vetë në fund të pushimit, ndaj njoftimi i telefonit me etiketën `rest` nuk kalon në orë (që të mos
     * dridhet dy herë). Vetëm kur ora mund ta bëjë këtë (leja e sensorëve, pra shërbimi në plan të parë mund të niset);
     * pa të, njoftimi i telefonit mbetet i vetmi paralajmërim dhe kalon si zakonisht.
     */
    fun apply(context: Context) {
        try {
            val skipRest = Perms.hasHeart(context)
            val builder = BridgingConfig.Builder(context, true)
            if (skipRest) builder.addExcludedTag(REST_TAG)
            BridgingManager.fromContext(context).setConfig(builder.build())
        } catch (e: Exception) {
            // Mbetet sjellja e sistemit: njoftimi kalon.
        }
    }
}

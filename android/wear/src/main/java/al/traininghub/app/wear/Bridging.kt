package al.traininghub.app.wear

import android.content.Context
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager

object Bridging {
    /** Etiketa që telefoni i vë njoftimit "Pushimi mbaroi" (`setBridgeTag("rest")`). */
    const val REST_TAG = "rest"

    /**
     * Ora e dridh vetë në fund të pushimit vetëm sa punon [SessionService]; atëherë njoftimi i telefonit me etiketën `rest`
     * nuk kalon në orë (që të mos dridhet dy herë). Përjashtimi vendoset nga shërbimi kur niset me sukses dhe hiqet kur
     * ndalet (ose kur nisja dështon), që kur shërbimi s'punon njoftimi i telefonit të kalojë dhe ora të dridhet nga ai.
     */
    fun setRestExcluded(context: Context, excluded: Boolean) {
        try {
            val builder = BridgingConfig.Builder(context, true)
            if (excluded) builder.addExcludedTag(REST_TAG)
            BridgingManager.fromContext(context).setConfig(builder.build())
        } catch (e: Exception) {
            // Mbetet sjellja e sistemit: njoftimi kalon.
        }
    }

    /** Pas nisjes së procesit: konfigurimi ndjek gjendjen e vërtetë të shërbimit (një proces i ri s'e ka shërbimin). */
    fun sync(context: Context) = setRestExcluded(context, SessionService.running)
}

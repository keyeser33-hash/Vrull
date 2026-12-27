package al.traininghub.app;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pushimi që po numëron te njoftimi, pa Android: JSON-i që SessionNotifier ruan te KEY_REST. Një "Live Update" që
 * përdoruesi e hoqi me dorë (V256) mbetet i hequr sa zgjat ai pushim, edhe kur JS-i e merr pas hapjes së app-it ose e
 * zgjat me +15 s; pushimi i setit tjetër shfaqet përsëri.
 */
final class RestState {

    private static final String DISMISSED = "dismissed";

    private RestState() {}

    /**
     * Pushimi deri në `endsAt`. `continued`: JS-i vazhdon atë që është tashmë te telefoni (`previous`), me të njëjtin fund
     * ose me një tjetër; përndryshe nis një i ri, edhe kur i mëparshmi po numëron ende.
     */
    static JSONObject start(JSONObject previous, long endsAt, boolean continued, String title, String body, String channel, String channelText) {
        JSONObject rest = new JSONObject();
        try {
            rest.put("endsAt", endsAt);
            rest.put("title", title);
            rest.put("body", body);
            rest.put("channel", channel);
            rest.put("channelText", channelText);
            if (continued && dismissed(previous)) rest.put(DISMISSED, true);
        } catch (JSONException ignored) {
            // Emrat janë fiksë dhe vlerat të thjeshta: put nuk dështon.
        }
        return rest;
    }

    /** Njoftimi i pushimit që mbaron në `key` u hoq me dorë; false kur te telefoni është tashmë një tjetër. */
    static boolean dismiss(JSONObject rest, String key) {
        if (!rest.has("endsAt") || !key.equals(String.valueOf(rest.optLong("endsAt")))) return false;
        try {
            rest.put(DISMISSED, true);
        } catch (JSONException ignored) {
            // Si më sipër.
        }
        return true;
    }

    static boolean dismissed(JSONObject rest) {
        return rest.optBoolean(DISMISSED);
    }
}

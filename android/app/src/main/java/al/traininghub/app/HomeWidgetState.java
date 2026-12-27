package al.traininghub.app;

import androidx.annotation.Nullable;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Çfarë tregojnë widget-et "Vrull sot" (V155) dhe "Uji dhe proteina" (V255) në një çast, pa Android: JS-i jep
 * pamjen me tekstet gati (src/widget/widget-state.ts), këtu zgjidhet pjesa e çastit dhe uji merr gotat e radhës që
 * JS-i nuk i ka zbatuar ende. Pjesët janë njëra pas tjetrës: vlen e para që nuk ka mbaruar (`frameAt` te widget-state.ts); pas të fundit,
 * pamja `stale` ("Hape Vrullin për ditën e re"). Përdor vetëm API-n e org.json që ka Android-i.
 */
final class HomeWidgetState {

    static final String ACTION_START = "start";
    static final String ACTION_RESUME = "resume";
    static final String ACTION_OPEN = "open";
    /** Proteina te widget-i i vogël (V255): hap Ushqimin. */
    static final String ACTION_NUTRITION = "nutrition";
    private static final String LITRES = "\u00A0L";

    /** Tekstet e widget-it para pamjes së parë nga app-i (nga strings.xml). */
    static final class Defaults {
        final String label;
        final String title;
        final String actionLabel;
        final String waterLabel;
        final String waterShort;
        final String waterSpoken;

        Defaults(String label, String title, String actionLabel, String waterLabel, String waterShort, String waterSpoken) {
            this.label = label;
            this.title = title;
            this.actionLabel = actionLabel;
            this.waterLabel = waterLabel;
            this.waterShort = waterShort;
            this.waterSpoken = waterSpoken;
        }
    }

    /** Një pamje e gatshme për vizatim. */
    static final class View {
        String label;
        String title;
        /** Null: rreshti fshihet. */
        @Nullable String protein;
        /** Null: rreshti dhe butoni i ujit fshihen. */
        @Nullable String water;
        /** Widget-i i vogël (V255): "1,75" dhe "nga 3,5 L"; pa synim "1,75 L" dhe null. Me `water` null del vetëm titulli. */
        @Nullable String waterValue;
        @Nullable String waterGoal;
        /** Proteina e ditës te widget-i i vogël (V255): "Proteina", "120", "nga 180 g" dhe e tëra për lexuesin e ekranit. */
        @Nullable String proteinLabel;
        @Nullable String proteinValue;
        @Nullable String proteinGoal;
        @Nullable String proteinText;
        String action = ACTION_OPEN;
        String actionLabel;
        String waterLabel;
        String waterShort;
        String waterSpoken;
        /** Sa shton butoni i ujit. */
        int waterMl = 250;
        /** Kur ndryshon pamja vetë (fundi i pjesës), ose Long.MAX_VALUE. */
        long until = Long.MAX_VALUE;
    }

    private HomeWidgetState() {}

    static View view(@Nullable JSONObject snapshot, @Nullable JSONArray taps, long now, Defaults defaults) {
        View view = new View();
        view.label = defaults.label;
        view.title = defaults.title;
        view.actionLabel = defaults.actionLabel;
        view.waterLabel = defaults.waterLabel;
        view.waterShort = defaults.waterShort;
        view.waterSpoken = defaults.waterSpoken;
        if (snapshot == null || snapshot.optInt("version") != 1) return view;
        view.label = snapshot.optString("label", defaults.label);
        view.waterLabel = snapshot.optString("waterLabel", defaults.waterLabel);
        view.waterShort = snapshot.optString("waterShort", defaults.waterShort);
        view.waterSpoken = snapshot.optString("waterSpoken", defaults.waterSpoken);
        view.waterMl = snapshot.optInt("waterMl", 250);
        JSONObject frame = frameAt(snapshot.optJSONArray("frames"), now);
        if (frame == null) {
            JSONObject stale = snapshot.optJSONObject("stale");
            if (stale != null) {
                view.title = stale.optString("title", defaults.title);
                view.actionLabel = stale.optString("actionLabel", defaults.actionLabel);
            }
            return view;
        }
        view.title = frame.optString("title");
        view.protein = frame.isNull("protein") ? null : frame.optString("protein", null);
        String action = frame.optString("action", ACTION_OPEN);
        view.action = ACTION_START.equals(action) || ACTION_RESUME.equals(action) ? action : ACTION_OPEN;
        view.actionLabel = frame.optString("actionLabel", defaults.actionLabel);
        view.until = frame.optLong("until", Long.MAX_VALUE);
        JSONObject water = frame.optJSONObject("water");
        if (water != null) {
            String decimal = snapshot.optString("decimal", ".");
            view.water = waterText(water, taps, decimal);
            view.waterGoal = text(water, "goal");
            String total = litres(water.optInt("totalMl") + added(water, taps), decimal);
            view.waterValue = view.waterGoal == null ? total + LITRES : total;
        }
        JSONObject protein = frame.optJSONObject("proteinDay");
        if (protein != null) {
            view.proteinLabel = text(protein, "label");
            view.proteinValue = text(protein, "value");
            view.proteinGoal = text(protein, "goal");
            view.proteinText = text(protein, "text");
        } else {
            // Pamja e ruajtur nga një version para V255: deri te hapja e parë e app-it, rreshti i "Vrull sot".
            view.proteinValue = view.protein;
            view.proteinText = view.protein;
        }
        return view;
    }

    /** Teksti i një fushe, ose null kur mungon ose është null te JSON-i. */
    @Nullable
    private static String text(JSONObject json, String name) {
        return json.isNull(name) ? null : json.optString(name);
    }

    /**
     * Uji i ditës për pllakën "+250 ml" (V247): null kur s'ka ku të shtohet (app-i s'është nisur ose pa hyrje, si te
     * widget-i pa butonin e ujit); "" kur totali s'dihet (app-i s'u hap këtë ditë); përndryshe "1,75 L".
     */
    @Nullable
    static String tileTotal(@Nullable JSONObject snapshot, @Nullable JSONArray taps, long now) {
        if (snapshot == null || snapshot.optInt("version") != 1) return null;
        JSONObject frame = frameAt(snapshot.optJSONArray("frames"), now);
        if (frame == null) return "";
        JSONObject water = frame.optJSONObject("water");
        if (water == null) return null;
        int total = water.optInt("totalMl") + added(water, taps);
        return litres(total, snapshot.optString("decimal", ".")) + LITRES;
    }

    /** Gotat që presin brenda ditës së ushqimit të pamjes: me `date` (rikujtuesit) sipas ditës, përndryshe sipas orës. */
    private static int added(JSONObject water, @Nullable JSONArray taps) {
        long from = water.optLong("from");
        long until = water.optLong("until", Long.MAX_VALUE);
        int added = 0;
        for (int i = 0; taps != null && i < taps.length(); i++) {
            JSONObject tap = taps.optJSONObject(i);
            if (tap == null) continue;
            long at = tap.optLong("at");
            boolean today = tap.has("date") ? tap.optString("date").equals(water.optString("date")) : at >= from && at < until;
            if (today) added += tap.optInt("ml");
        }
        return added;
    }

    @Nullable
    static JSONObject frameAt(@Nullable JSONArray frames, long now) {
        for (int i = 0; frames != null && i < frames.length(); i++) {
            JSONObject frame = frames.optJSONObject(i);
            if (frame != null && now < frame.optLong("until", Long.MAX_VALUE)) return frame;
        }
        return null;
    }

    /** "Uji 1,75 nga 3,5 L": shuma e pamjes dhe gotat e radhës brenda ditës së ushqimit të saj. */
    static String waterText(JSONObject water, @Nullable JSONArray taps, String decimal) {
        int added = added(water, taps);
        if (added == 0) return water.optString("text");
        return water.optString("template").replace("{total}", litres(water.optInt("totalMl") + added, decimal));
    }

    /** Litrat si te matësi i Sot (`litres` te widget-state.ts): 1–2 shifra pas presjes, "0,25", "1,5", "3,0". */
    static String litres(int ml, String decimal) {
        BigDecimal value = BigDecimal.valueOf(ml).movePointLeft(3).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros();
        if (value.scale() < 1) value = value.setScale(1, RoundingMode.UNNECESSARY);
        return value.toPlainString().replace(".", decimal);
    }
}

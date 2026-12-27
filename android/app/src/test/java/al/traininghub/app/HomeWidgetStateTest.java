package al.traininghub.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;

/**
 * Çfarë tregojnë "Vrull sot" dhe "Uji dhe proteina" (V155, V255) nga pamja e JS-it dhe gotat e radhës. Pamja është
 * resources/widget-v1.json, që src/widget/widget-native.test.ts e krahason me atë që shkruan vërtet JS-i: një emër i
 * ndryshuar te njëra anë e rrëzon njërën nga dy provat.
 */
public class HomeWidgetStateTest {

    private static final HomeWidgetState.Defaults DEFAULTS = new HomeWidgetState.Defaults("Vrull sot", "Hape Vrullin", "Hap", "+250\u00A0ml", "+250", "Shto 250 ml ujë");

    private JSONObject snapshot;
    /** Pjesa e parë (dita e stërvitjes, me synime), e dyta (dita tjetër, pa synime) dhe çasti pas tyre. */
    private long today;
    private long tomorrow;
    private long later;

    @Before
    public void readSnapshot() throws Exception {
        try (InputStream file = HomeWidgetStateTest.class.getResourceAsStream("/widget-v1.json")) {
            assertNotNull(file);
            snapshot = new JSONObject(new String(file.readAllBytes(), StandardCharsets.UTF_8));
        }
        JSONArray frames = snapshot.getJSONArray("frames");
        assertEquals(2, frames.length());
        today = frames.getJSONObject(0).getLong("from");
        tomorrow = frames.getJSONObject(1).getLong("from");
        later = frames.getJSONObject(1).getLong("until");
    }

    private HomeWidgetState.View view(JSONArray taps, long now) {
        return HomeWidgetState.view(snapshot, taps, now, DEFAULTS);
    }

    private static JSONObject glass(long at) throws JSONException {
        return new JSONObject().put("id", "g" + at).put("ml", 250).put("at", at);
    }

    @Test
    public void freshSnapshot() {
        HomeWidgetState.View view = view(new JSONArray(), today);
        assertEquals("Gjoks, triceps, pulpa · 18:00", view.title);
        assertEquals(HomeWidgetState.ACTION_START, view.action);
        assertEquals("Uji 1,5 nga 3,5\u00A0L", view.water);
        assertEquals("1,5", view.waterValue);
        assertEquals("nga 3,5\u00A0L", view.waterGoal);
        assertEquals("Proteina", view.proteinLabel);
        assertEquals("120", view.proteinValue);
        assertEquals("nga 180\u00A0g", view.proteinGoal);
        assertEquals("Proteina 120 nga 180\u00A0g", view.proteinText);
        assertEquals("Proteina: mbeten 60\u00A0g", view.protein);
        assertEquals(tomorrow, view.until);
    }

    @Test
    public void queuedGlassesAreInEveryWaterNumber() throws Exception {
        JSONObject water = snapshot.getJSONArray("frames").getJSONObject(0).getJSONObject("water");
        JSONArray taps = new JSONArray()
            .put(glass(water.getLong("from")))
            // Rikujtuesi e jep ditën, jo orën (V247).
            .put(new JSONObject().put("ml", 250).put("date", water.getString("date")))
            // Këto dy janë të ditëve të tjera të ushqimit.
            .put(glass(water.getLong("until")))
            .put(new JSONObject().put("ml", 250).put("date", "2020-01-01"));
        HomeWidgetState.View view = view(taps, today);
        assertEquals("2,0", view.waterValue);
        assertEquals("nga 3,5\u00A0L", view.waterGoal);
        assertEquals("Uji 2,0 nga 3,5\u00A0L", view.water);
        assertEquals("2,0\u00A0L", HomeWidgetState.tileTotal(snapshot, taps, today));
        assertEquals("120", view.proteinValue);
    }

    @Test
    public void withoutGoalsTheNumbersCarryTheirUnit() throws Exception {
        HomeWidgetState.View view = view(new JSONArray(), tomorrow);
        assertEquals("Ditë pushimi", view.title);
        assertEquals(HomeWidgetState.ACTION_OPEN, view.action);
        assertEquals("0,0\u00A0L", view.waterValue);
        assertNull(view.waterGoal);
        assertEquals("30\u00A0g", view.proteinValue);
        assertNull(view.proteinGoal);
        assertEquals("Proteina 30\u00A0g", view.proteinText);
        // "Vrull sot" nuk ka çfarë të thotë për proteinën që mbetet.
        assertNull(view.protein);
        assertEquals("0,25\u00A0L", view(new JSONArray().put(glass(tomorrow)), tomorrow).waterValue);
    }

    @Test
    public void afterTheLastFrameThereAreNoOldNumbers() throws Exception {
        HomeWidgetState.View view = view(new JSONArray().put(glass(later)), later);
        assertEquals("Hape Vrullin për ditën e re", view.title);
        assertNull(view.water);
        assertNull(view.waterValue);
        assertNull(view.protein);
        assertNull(view.proteinText);
        assertEquals(Long.MAX_VALUE, view.until);
        assertEquals("", HomeWidgetState.tileTotal(snapshot, null, later));
    }

    @Test
    public void beforeTheAppHasWrittenAnything() {
        HomeWidgetState.View view = HomeWidgetState.view(null, null, today, DEFAULTS);
        assertEquals("Hape Vrullin", view.title);
        assertNull(view.water);
        assertNull(view.proteinText);
        assertNull(HomeWidgetState.tileTotal(null, null, today));
    }

    @Test
    public void snapshotOfAnOlderVersionStillHasBothNumbers() throws Exception {
        // Përditësimi i app-it e rivizaton widget-in para se JS-i të shkruajë pamjen e re: pa `proteinDay` dhe pa `goal`.
        JSONObject frame = snapshot.getJSONArray("frames").getJSONObject(0);
        frame.remove("proteinDay");
        frame.getJSONObject("water").remove("goal");
        HomeWidgetState.View view = view(new JSONArray(), today);
        assertEquals("1,5\u00A0L", view.waterValue);
        assertNull(view.waterGoal);
        assertEquals("Proteina: mbeten 60\u00A0g", view.proteinValue);
        assertEquals("Proteina: mbeten 60\u00A0g", view.proteinText);
        assertNull(view.proteinGoal);
    }
}

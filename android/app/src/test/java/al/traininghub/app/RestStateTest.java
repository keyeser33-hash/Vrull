package al.traininghub.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

/** Pushimi te njoftimi (V256): sa kohë mbetet i hequr një "Live Update" që përdoruesi e hoqi me dorë. */
public class RestStateTest {

    private static final long END = 1_798_340_900_000L;

    private static JSONObject start(JSONObject previous, long endsAt, boolean continued) {
        return RestState.start(previous, endsAt, continued, "Pushimi mbaroi", "Seti tjetër", "Pushimi", "Kur mbaron pushimi");
    }

    /** Si te telefoni: pushimi shkruhet dhe lexohet si tekst te SharedPreferences. */
    private static JSONObject saved(JSONObject rest) throws Exception {
        return new JSONObject(rest.toString());
    }

    private static JSONObject dismissed() throws Exception {
        JSONObject rest = start(new JSONObject(), END, false);
        assertTrue(RestState.dismiss(rest, String.valueOf(END)));
        return saved(rest);
    }

    @Test
    public void newRestKeepsItsEndAndTexts() throws Exception {
        JSONObject rest = saved(start(new JSONObject(), END, false));
        assertEquals(END, rest.optLong("endsAt"));
        assertEquals("Pushimi mbaroi", rest.optString("title"));
        assertEquals("Seti tjetër", rest.optString("body"));
        assertEquals("Pushimi", rest.optString("channel"));
        assertEquals("Kur mbaron pushimi", rest.optString("channelText"));
        assertFalse(RestState.dismissed(rest));
    }

    @Test
    public void openingTheAppDoesNotBringADismissedRestBack() throws Exception {
        // "Ruaj setin" te ekrani i kyçur, njoftimi hiqet me gisht, pastaj JS-i merr të njëjtin pushim (`adopt`).
        JSONObject adopted = start(dismissed(), END, true);
        assertTrue(RestState.dismissed(saved(adopted)));
        assertEquals(END, adopted.optLong("endsAt"));
    }

    @Test
    public void fifteenMoreSecondsAreTheSameRest() throws Exception {
        JSONObject longer = start(dismissed(), END + 15_000, true);
        assertTrue(RestState.dismissed(saved(longer)));
        assertEquals(END + 15_000, longer.optLong("endsAt"));
        assertTrue(RestState.dismissed(start(longer, END + 30_000, true)));
    }

    @Test
    public void anEarlierSetInTheQueueDoesNotBringItBack() throws Exception {
        // Dy sete nga njoftimi: JS-i merr së pari pushimin e të parit, pastaj atë që përdoruesi hoqi.
        JSONObject first = start(dismissed(), END - 40_000, true);
        assertTrue(RestState.dismissed(start(saved(first), END, true)));
    }

    @Test
    public void theNextRestIsShown() throws Exception {
        assertFalse(RestState.dismissed(start(dismissed(), END + 90_000, false)));
        // Pa pushim të mëparshëm te telefoni (u kapërcye ose mbaroi) s'ka çfarë të mbahet.
        assertFalse(RestState.dismissed(start(new JSONObject(), END, true)));
        // Një pushim që po shihet mbetet i dukshëm edhe me +15 s.
        assertFalse(RestState.dismissed(start(start(new JSONObject(), END, false), END + 15_000, true)));
    }

    @Test
    public void dismissingAnOldRestLeavesTheNewOne() {
        JSONObject rest = start(new JSONObject(), END + 90_000, false);
        assertFalse(RestState.dismiss(rest, String.valueOf(END)));
        assertFalse(RestState.dismissed(rest));
        // Pa pushim te telefoni: heqja nuk krijon një.
        JSONObject none = new JSONObject();
        assertFalse(RestState.dismiss(none, String.valueOf(END)));
        assertEquals(0, none.length());
    }
}

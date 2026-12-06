package al.traininghub.app.wear

import org.junit.Assert.assertEquals
import org.junit.Test

class HeartWindowsTest {
    @Test fun oneSampleForEachFiveSecondWindowWithMeanAndMidTime() {
        val w = HeartWindows()
        // Dritarja 0–5 s: 100, 110, 120; dritarja 5–10 s: 130.
        w.add(500, 100.0); w.add(2_000, 110.0); w.add(4_999, 120.0); w.add(5_000, 130.0)
        // Në 7 s dritarja e dytë ende hapet: vetëm e para del.
        assertEquals(listOf(2_500L to 110), w.pending(7_000))
        assertEquals(listOf(2_500L to 110, 7_500L to 130), w.pending(10_000))
    }

    @Test fun fourHoursOfOnePointPerSecondFitsPhoneLimit() {
        val w = HeartWindows()
        for (s in 0 until 4 * 3600) w.add(s * 1000L, 100.0 + s % 5)
        val all = w.pending(4 * 3600 * 1000L)
        assertEquals(2_880, all.size)
        assert(all.size <= 3_000)
    }

    @Test fun ackRemovesSentAndDrainAllClosesOpenWindow() {
        val w = HeartWindows()
        w.add(0, 100.0); w.add(5_000, 120.0); w.add(10_000, 140.0)
        assertEquals(2, w.pending(10_500).size)
        w.ack(1)
        assertEquals(listOf(7_500L to 120), w.pending(10_500))
        // Stop: edhe dritarja e hapur del.
        assertEquals(listOf(7_500L to 120, 12_500L to 140), w.drainAll())
        assertEquals(0, w.pending(99_000).size)
    }

    @Test fun capDropsOldest() {
        val w = HeartWindows(maxSamples = 3)
        for (i in 0 until 6) w.add(i * 5_000L, 100.0 + i)
        assertEquals(listOf(17_500L to 103, 22_500L to 104, 27_500L to 105), w.pending(30_000))
    }

    @Test fun ignoresNonPositive() {
        val w = HeartWindows()
        w.add(0, 0.0); w.add(1, -5.0)
        assertEquals(0, w.drainAll().size)
    }
}

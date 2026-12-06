package al.traininghub.app.wear

import kotlin.math.roundToInt

/**
 * Mostrat e zemrës në dritare 5 s (pa Android, me prova JVM): një mostër për çdo dritare, mesatarja e pikave të saj me
 * kohën e mesit të dritares. Kështu kufiri i telefonit (3 000 mostra) mbulon 4 orë, jo 50 minuta me një pikë çdo sekondë.
 * Dritarja e hapur mbyllet kur vjen pika e dritares tjetër ose kur kërkohen mostrat pasi koha e saj kaloi.
 */
class HeartWindows(
    private val windowMs: Long = WINDOW_MS,
    private val maxSamples: Int = MAX_SAMPLES,
) {
    private val done = ArrayList<Pair<Long, Int>>()
    private var openIndex = Long.MIN_VALUE
    private var sum = 0.0
    private var count = 0

    @Synchronized
    fun add(timeMs: Long, bpm: Double) {
        if (bpm <= 0.0) return
        val index = Math.floorDiv(timeMs, windowMs)
        if (count > 0 && index != openIndex) closeOpen()
        openIndex = index
        sum += bpm
        count++
    }

    private fun closeOpen() {
        if (count == 0) return
        done.add((openIndex * windowMs + windowMs / 2) to (sum / count).roundToInt())
        if (done.size > maxSamples) done.removeAt(0)
        sum = 0.0
        count = 0
    }

    /** Dritaret e mbyllura deri tani (dritarja ku është `now` mbetet e hapur); mostrat mbeten derisa të pranohen me [ack]. */
    @Synchronized
    fun pending(now: Long): List<Pair<Long, Int>> {
        if (count > 0 && openIndex < Math.floorDiv(now, windowMs)) closeOpen()
        return ArrayList(done)
    }

    /** Dërgimi i parë [n] mostrave u bë. */
    @Synchronized
    fun ack(n: Int) {
        repeat(minOf(n, done.size)) { done.removeAt(0) }
    }

    /** Të gjitha mostrat, edhe dritarja e hapur (kur mbyllet matja); e zbraz. */
    @Synchronized
    fun drainAll(): List<Pair<Long, Int>> {
        closeOpen()
        val out = ArrayList(done)
        done.clear()
        return out
    }

    companion object {
        const val WINDOW_MS = 5_000L

        /** 4 orë me një mostër çdo 5 s = 2 880 (kufiri i telefonit: 3 000). */
        const val MAX_SAMPLES = 2_880
    }
}

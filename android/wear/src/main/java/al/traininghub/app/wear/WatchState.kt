package al.traininghub.app.wear

import org.json.JSONObject
import kotlin.math.max

// Logjika e orës pa Android (prova JVM te src/test): leximi i marrëveshjes /vrull/session (SPEC §0.3o), gjendja që
// tregon ekrani, numërimi i pushimit, −/+ lokale dhe radha e prekjeve kur telefoni s'arrihet.

/** Versioni i marrëveshjes që kjo orë e kupton (fusha `v`). */
const val PROTOCOL_VERSION = 1

data class WatchTexts(
    val save: String,
    val skipRest: String,
    val rest: String,
    val waiting: String,
    val choosePhone: String,
    val lower: String,
    val raise: String,
    val bpm: String,
    /** "Seti {set} nga {sets}": vjen nga telefoni në gjuhën e app-it; rezerva është teksti i orës. */
    val setOf: String = "",
) {
    /** "Seti 2 nga 4" nga `setOf` (parametrat {set} dhe {sets}). */
    fun setLine(set: Int, sets: Int): String =
        setOf.replace("{set}", set.toString()).replace("{sets}", sets.toString())

    companion object {
        // Teksti bazë kur telefoni s'ka dërguar `texts` (pa seancë ose me tekste që mungojnë); gjuha nga `language`.
        fun forLanguage(language: String?): WatchTexts =
            if (language == "en") {
                WatchTexts("Save set", "Skip rest", "Rest", "Start the session on your phone", "Choose on your phone", "Fewer", "More", "bpm", "Set {set} of {sets}")
            } else {
                WatchTexts("Ruaj setin", "Kapërce pushimin", "Pushimi", "Nis seancën te telefoni", "Zgjidhe te telefoni", "Më pak", "Më shumë", "bpm", "Seti {set} nga {sets}")
            }

        /** Teksti i kërkesës për lejen e zemrës (herën e parë, para dialogut të sistemit). */
        fun heartPermission(language: String?): String =
            if (language == "en") "Vrull reads your heart rate during the session" else "Vrull lexon ritmin e zemrës gjatë seancës"

        fun allow(language: String?): String = if (language == "en") "Allow" else "Lejo"

        /** Rreshti i vogël pas refuzimit të lejes: hap cilësimet e app-it. */
        fun allowSensor(language: String?): String = if (language == "en") "Allow sensor" else "Lejo sensorin"

        /** Prekja pret në radhë: telefoni s'arrihet. */
        fun phoneUnreachable(language: String?): String = if (language == "en") "Phone not reachable" else "Telefoni s'arrihet"

        /** Marrëveshja e telefonit është më e re se ajo që ora njeh. */
        fun updateWatchApp(language: String?): String = if (language == "en") "Update the watch app" else "Përditëso app-in e orës"
    }
}

data class WatchStep(
    val key: String,
    val title: String,
    val weight: String?,
    val weightUnit: String,
    val count: Int,
    val unit: String,
    val timed: Boolean,
    val canSave: Boolean,
    val target: String?,
    val set: Int,
    val sets: Int,
)

data class WatchRest(val endsAt: Long, val title: String)

data class WatchSession(
    val version: Int,
    val sessionId: String,
    val startedAt: Long,
    val step: WatchStep?,
    val done: Boolean,
    val doneTitle: String,
    val rest: WatchRest?,
    val texts: WatchTexts,
    val language: String,
)

enum class Screen { WAITING, SET, REST, DONE, UPDATE }

/** Një prekje e orës drejt telefonit: mesazhi /vrull/action. */
data class WatchAction(val type: String, val key: String, val endsAt: Long? = null, val at: Long? = null) {
    /**
     * `endsAt` (vetëm te `skipRest`): fundi i pushimit që ora po tregon; telefoni e krahason me pushimin e vet. `at`
     * (vetëm te `save`): çasti i prekjes, se mesazhi mund të presë orë të tëra në radhë (V247).
     */
    fun toJson(): String {
        val o = JSONObject().put("type", type).put("key", key)
        if (endsAt != null) o.put("endsAt", endsAt)
        if (at != null) o.put("at", at)
        return o.toString()
    }
}

/** Rezultati i leximit të `/vrull/session`. */
sealed interface Parsed {
    class Ok(val session: WatchSession) : Parsed

    /** `v` më i madh se [PROTOCOL_VERSION]: ora s'e kupton; `language` lexohet kur ka (për "Përditëso app-in e orës"). */
    class TooNew(val version: Int, val language: String?) : Parsed

    object Broken : Parsed
}

object WatchProtocol {
    /** Lexon JSON-in e `/vrull/session`. Kthen null kur është i prishur ose me version më të ri se ky. */
    fun parse(json: String): WatchSession? = (parseResult(json) as? Parsed.Ok)?.session

    fun parseResult(json: String): Parsed = try {
        val o = JSONObject(json)
        val v = o.getInt("v")
        if (v > PROTOCOL_VERSION) {
            Parsed.TooNew(v, o.optString("language", "").takeIf { it == "sq" || it == "en" })
        } else {
            val language = o.optString("language", "sq")
            val base = WatchTexts.forLanguage(language)
            val t = o.optJSONObject("texts")
            Parsed.Ok(
                WatchSession(
                    version = v,
                    sessionId = o.getString("sessionId"),
                    startedAt = o.optLong("startedAt", 0L),
                    step = o.optJSONObject("step")?.let { parseStep(it) },
                    done = o.optBoolean("done", false),
                    doneTitle = o.optString("doneTitle", ""),
                    rest = o.optJSONObject("rest")?.let { WatchRest(it.getLong("endsAt"), it.optString("title", "")) },
                    texts = if (t == null) base else WatchTexts(
                        save = t.optString("save", base.save),
                        skipRest = t.optString("skipRest", base.skipRest),
                        rest = t.optString("rest", base.rest),
                        waiting = t.optString("waiting", base.waiting),
                        choosePhone = t.optString("choosePhone", base.choosePhone),
                        lower = t.optString("lower", base.lower),
                        raise = t.optString("raise", base.raise),
                        bpm = t.optString("bpm", base.bpm),
                        setOf = t.optString("setOf", "").ifBlank { base.setOf },
                    ),
                    language = language,
                ),
            )
        }
    } catch (e: Exception) {
        Parsed.Broken
    }

    private fun parseStep(o: JSONObject) = WatchStep(
        key = o.getString("key"),
        title = o.optString("title", ""),
        weight = if (o.isNull("weight")) null else o.optString("weight"),
        weightUnit = o.optString("weightUnit", ""),
        count = o.optInt("count", 0),
        unit = o.optString("unit", ""),
        timed = o.optBoolean("timed", false),
        canSave = o.optBoolean("canSave", true),
        target = if (o.isNull("target")) null else o.optString("target"),
        set = o.optInt("set", 1),
        sets = o.optInt("sets", 1),
    )
}

/**
 * Gjendja që tregon ekrani. Ora nuk ndryshon asgjë vetë: telefoni është e vërteta. −/+ janë një parashikim i
 * përkohshëm me të njëjtin rregull dhe kufij si `SessionNotifier.onAdjust` te telefoni (përsëritjet ±1 mes 1 dhe 999,
 * sekondat ±5 mes 5 dhe 3600, mbi `count` aktual); parashikimi pastrohet sa herë vjen një gjendje e re për të njëjtin hap.
 */
class WatchState(private val resaveAfterMs: Long = 15_000L, private val staleAfterMs: Long = STALE_AFTER_MS) {
    var session: WatchSession? = null
        private set

    /** Marrëveshja e telefonit është më e re se ajo që ora njeh: ora kërkon përditësimin e app-it të vet. */
    var tooNew: Boolean = false
        private set

    /** Gjuha e telefonit kur u lexua nga mesazhi me version të ri (null = nga sistemi). */
    var tooNewLanguage: String? = null
        private set

    /** Numri që pret telefonin pas −/+ (parashikim), ose null. */
    private var predicted: Int? = null
    private var restTotalMs = 0L
    private var restEndsAt = -1L
    private var savedKey: String? = null
    private var savedAt = 0L

    /** Kur ndryshoi gjendja nga telefoni për herë të fundit (ms); për seancën e harruar. */
    private var changedAt = 0L

    /** Gjendja e re nga telefoni (`now` në ms). */
    fun update(next: WatchSession?, now: Long) {
        val old = session
        if (next != old || tooNew) changedAt = now
        tooNew = false
        tooNewLanguage = null
        // Çdo gjendje e re e telefonit është e vërteta: parashikimi i −/+ largohet (edhe për të njëjtin hap).
        predicted = null
        val newStep = next?.step
        if (newStep?.key != savedKey) savedKey = null
        val nextRest = next?.rest
        if (nextRest == null) {
            restEndsAt = -1L
        } else if (nextRest.endsAt != restEndsAt) {
            restEndsAt = nextRest.endsAt
            restTotalMs = max(1L, nextRest.endsAt - now)
        }
        session = next
    }

    /** Mesazhi me `v` më të madh se ky version: s'ka seancë që kuptohet, ora kërkon përditësimin e app-it. */
    fun updateTooNew(language: String?, now: Long) {
        update(null, now)
        tooNew = true
        tooNewLanguage = language
    }

    /** Gjendja nga telefoni s'ka ndryshuar për [staleAfterMs]: ExerciseClient dhe shërbimi mund të ndalen. */
    fun isStale(now: Long): Boolean = session != null && now - changedAt >= staleAfterMs

    /** Sa ms mbeten deri te "seanca e harruar", ose null pa seancë. */
    fun staleInMs(now: Long): Long? = if (session == null) null else max(0L, changedAt + staleAfterMs - now)

    fun screen(now: Long): Screen {
        if (tooNew) return Screen.UPDATE
        val s = session ?: return Screen.WAITING
        val rest = s.rest
        return when {
            rest != null && now < rest.endsAt -> Screen.REST
            s.step != null -> Screen.SET
            s.done -> Screen.DONE
            else -> Screen.WAITING
        }
    }

    /** Sekondat që mbeten, të rrumbullakosura lart; 0 kur mbaroi. */
    fun restSecondsLeft(now: Long): Int {
        val rest = session?.rest ?: return 0
        val left = rest.endsAt - now
        return if (left <= 0) 0 else ((left + 999) / 1000).toInt()
    }

    /** Pjesa e mbetur e rrethit, 1 → 0. */
    fun restFraction(now: Long): Float {
        val rest = session?.rest ?: return 0f
        if (restTotalMs <= 0) return 0f
        return ((rest.endsAt - now).toFloat() / restTotalMs).coerceIn(0f, 1f)
    }

    /** Numri që tregon ora: parashikimi i −/+ kur pret, përndryshe ai i telefonit. */
    fun displayCount(): Int = predicted ?: session?.step?.count ?: 0

    /** −/+ lokale; kthen veprimin që duhet dërguar, ose null kur s'ka çfarë të ndryshohet (kufiri ose s'ka zgjedhje). */
    fun adjust(raise: Boolean): WatchAction? {
        val step = session?.step ?: return null
        if (!step.canSave) return null
        val base = displayCount()
        val next = adjusted(step.timed, base, raise)
        if (next == base) return null
        predicted = next
        return WatchAction(if (raise) "raise" else "lower", step.key)
    }

    /** "Ruaj setin": një herë për çdo `key`, edhe kur prekja përsëritet. */
    fun save(now: Long): WatchAction? {
        val step = session?.step ?: return null
        if (!step.canSave) return null
        if (savedKey == step.key && now - savedAt < resaveAfterMs) return null
        savedKey = step.key
        savedAt = now
        return WatchAction("save", step.key, at = now)
    }

    /** "Kapërce pushimin": mban `endsAt` të pushimit që po tregohet, që telefoni të dallojë një prekje të vonuar. */
    fun skipRest(): WatchAction? {
        val s = session ?: return null
        val rest = s.rest ?: return null
        return WatchAction("skipRest", s.step?.key ?: "", rest.endsAt)
    }

    companion object {
        /** Sa kohë pa ndryshim nga telefoni para se seanca konsiderohet e harruar (3 orë). */
        const val STALE_AFTER_MS = 3 * 60 * 60 * 1000L

        /** Rregulli i `SessionNotifier.onAdjust`: njësitë ±1 (1–999) ose sekondat ±5 (5–3600) mbi numrin aktual. */
        fun adjusted(timed: Boolean, count: Int, raise: Boolean): Int {
            val delta = (if (timed) 5 else 1) * (if (raise) 1 else -1)
            val next = count + delta
            return if (timed) next.coerceIn(5, 3600) else next.coerceIn(1, 999)
        }
    }
}

/**
 * Prekjet që presin kur telefoni s'arrihet, me kohën kur hynë. Një "save" (ose "skipRest") për të njëjtin `key` hyn vetëm
 * një herë; −/+ mblidhen; një `skipRest` që ka pritur më shumë se [skipRestMaxAgeMs] hidhet (pushimi ka mbaruar).
 * Radha ruhet në memorie dhe çdo veprim kalon nga një lock i vetëm: shtimi vjen nga main, leximi dhe heqja nga Default.
 */
class ActionQueue(
    private val maxSize: Int = 50,
    private val skipRestMaxAgeMs: Long = 5_000L,
    private val unreachableAfterMs: Long = 5_000L,
) {
    private class Entry(val action: WatchAction, val addedAt: Long)

    private val lock = Any()
    private val items = ArrayDeque<Entry>()
    private var failed = false

    val size: Int get() = synchronized(lock) { items.size }

    fun add(action: WatchAction, now: Long = System.currentTimeMillis()) = synchronized(lock) {
        val once = action.type == "save" || action.type == "skipRest"
        if (once && items.any { it.action.type == action.type && it.action.key == action.key }) return@synchronized
        if (items.size >= maxSize) items.removeFirst()
        items.addLast(Entry(action, now))
    }

    /** I pari në radhë (pa e hequr), pasi hidhen `skipRest`-et e vjetra; hiqet me [pop] vetëm kur dërgimi u bë. */
    fun peek(now: Long = System.currentTimeMillis()): WatchAction? = synchronized(lock) {
        items.removeAll { it.action.type == "skipRest" && now - it.addedAt > skipRestMaxAgeMs }
        if (items.isEmpty()) failed = false
        items.firstOrNull()?.action
    }

    /** Heq veprimin e dërguar (nga identiteti): dërgimi që u bë tregon se telefoni arrihet. */
    fun pop(action: WatchAction) = synchronized(lock) {
        val i = items.indexOfFirst { it.action === action }
        if (i >= 0) items.removeAt(i)
        failed = false
    }

    /** Dërgimi dështoi: telefoni s'arrihet deri sa një dërgim të kalojë ose radha të zbrazet. */
    fun markFailed() = synchronized(lock) { failed = true }

    /** Ora tregon "Telefoni s'arrihet": një prekje pret më shumë se [unreachableAfterMs], ose dërgimi dështoi. */
    fun unreachable(now: Long = System.currentTimeMillis()): Boolean = synchronized(lock) {
        if (items.isEmpty()) return@synchronized false
        failed || now - items.first().addedAt > unreachableAfterMs
    }
}

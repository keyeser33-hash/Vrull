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
) {
    companion object {
        // Teksti bazë para lidhjes së parë me telefonin (pa seancë nuk ka `texts`).
        fun forLanguage(language: String?): WatchTexts =
            if (language == "en") {
                WatchTexts("Save set", "Skip rest", "Rest", "Start the session on your phone", "Choose on your phone", "Fewer", "More", "bpm")
            } else {
                WatchTexts("Ruaj setin", "Kapërce pushimin", "Pushimi", "Nis seancën te telefoni", "Zgjidhe te telefoni", "Më pak", "Më shumë", "bpm")
            }

        /** Teksti i kërkesës për lejen e zemrës (herën e parë, para dialogut të sistemit). */
        fun heartPermission(language: String?): String =
            if (language == "en") "Vrull reads your heart rate during the session" else "Vrull lexon ritmin e zemrës gjatë seancës"

        fun allow(language: String?): String = if (language == "en") "Allow" else "Lejo"

        /** "Seti 2 nga 4": s'është te `texts` të marrëveshjes, ndaj ora e ka vetë në dy gjuhët. */
        fun setLine(language: String?, set: Int, sets: Int): String =
            if (language == "en") "Set $set of $sets" else "Seti $set nga $sets"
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

enum class Screen { WAITING, SET, REST, DONE }

/** Një prekje e orës drejt telefonit: mesazhi /vrull/action. */
data class WatchAction(val type: String, val key: String) {
    fun toJson(): String = JSONObject().put("type", type).put("key", key).toString()
}

object WatchProtocol {
    /** Lexon JSON-in e `/vrull/session`. Kthen null kur është i prishur ose me version më të ri se ky. */
    fun parse(json: String): WatchSession? = try {
        val o = JSONObject(json)
        val v = o.getInt("v")
        if (v > PROTOCOL_VERSION) {
            null
        } else {
            val language = o.optString("language", "sq")
            val base = WatchTexts.forLanguage(language)
            val t = o.optJSONObject("texts")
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
                ),
                language = language,
            )
        }
    } catch (e: Exception) {
        null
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
 * Gjendja që tregon ekrani. Ora nuk ndryshon asgjë vetë: telefoni është e vërteta, dhe −/+ janë vetëm shfaqje e
 * përkohshme deri sa vjen gjendja e re.
 */
class WatchState(private val resaveAfterMs: Long = 15_000L) {
    var session: WatchSession? = null
        private set

    /** −/+ të shtypura që telefoni s'i ka zbatuar ende (në njësi të numrit). */
    private var localDelta = 0
    private var restTotalMs = 0L
    private var restEndsAt = -1L
    private var savedKey: String? = null
    private var savedAt = 0L

    /** Gjendja e re nga telefoni (`now` në ms). Kthen false kur s'ka ndryshuar asgjë. */
    fun update(next: WatchSession?, now: Long) {
        val old = session
        val oldStep = old?.step
        val newStep = next?.step
        if (oldStep != null && newStep != null && oldStep.key == newStep.key) {
            // Telefoni zbatoi disa nga prekjet: pjesa e zbatuar hiqet nga ndryshimi lokal.
            localDelta -= newStep.count - oldStep.count
        } else {
            localDelta = 0
        }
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

    fun screen(now: Long): Screen {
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

    /** Numri që tregon ora: ai i telefonit plus −/+ që pritin. */
    fun displayCount(): Int = max(0, (session?.step?.count ?: 0) + localDelta)

    /** −/+ lokale; kthen veprimin që duhet dërguar, ose null kur s'ka çfarë të ndryshohet. */
    fun adjust(raise: Boolean): WatchAction? {
        val step = session?.step ?: return null
        if (!step.canSave) return null
        if (!raise && displayCount() <= 0) return null
        localDelta += if (raise) ADJUST_STEP else -ADJUST_STEP
        return WatchAction(if (raise) "raise" else "lower", step.key)
    }

    /** "Ruaj setin": një herë për çdo `key`, edhe kur prekja përsëritet. */
    fun save(now: Long): WatchAction? {
        val step = session?.step ?: return null
        if (!step.canSave) return null
        if (savedKey == step.key && now - savedAt < resaveAfterMs) return null
        savedKey = step.key
        savedAt = now
        return WatchAction("save", step.key)
    }

    fun skipRest(): WatchAction? {
        val s = session ?: return null
        if (s.rest == null) return null
        return WatchAction("skipRest", s.step?.key ?: "")
    }

    companion object {
        /** Sa ndryshon numri me një prekje të −/+ (njësia e njoftimit te telefoni). */
        const val ADJUST_STEP = 1
    }
}

/**
 * Prekjet që presin kur telefoni s'arrihet. Një "save" (ose "skipRest") për të njëjtin `key` hyn vetëm një herë;
 * −/+ mblidhen. Radha ruhet në memorie.
 */
class ActionQueue(private val maxSize: Int = 50) {
    private val items = ArrayDeque<WatchAction>()

    val size: Int get() = items.size

    fun add(action: WatchAction) {
        val once = action.type == "save" || action.type == "skipRest"
        if (once && items.any { it.type == action.type && it.key == action.key }) return
        if (items.size >= maxSize) items.removeFirst()
        items.addLast(action)
    }

    /** I pari në radhë (pa e hequr): dërgohet, dhe hiqet me [pop] vetëm kur dërgimi u bë. */
    fun peek(): WatchAction? = items.firstOrNull()

    fun pop() {
        if (items.isNotEmpty()) items.removeFirst()
    }
}

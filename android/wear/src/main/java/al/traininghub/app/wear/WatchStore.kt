package al.traininghub.app.wear

import java.util.concurrent.CopyOnWriteArraySet

/**
 * Gjendja e vetme e orës në memorie, e përbashkët mes shërbimit të mesazheve, shërbimit në plan të parë dhe
 * aktivitetit. E vërteta është DataItem `/vrull/session` te Data Layer (rilexohet kur hapet app-i), ndaj këtu
 * nuk ruhet asgjë në disk.
 */
object WatchStore {
    private val state = WatchState()
    val queue = ActionQueue()
    private val listeners = CopyOnWriteArraySet<() -> Unit>()

    /** Aktiviteti është i dukshëm: vetëm atëherë matet zemra me MeasureClient kur një app tjetër ka stërvitje. */
    @Volatile var visible = false
        private set

    /** Ritmi i fundit i matur (bpm), ose 0. */
    @Volatile var lastBpm = 0

    @Synchronized fun <T> read(block: (WatchState) -> T): T = block(state)

    /**
     * Gjendja e re nga telefoni: JSON i `/vrull/session`, ose null kur DataItem u fshi (seanca u mbyll). Një JSON i prishur
     * lë gjendjen siç është; një `v` më i ri se ky version tregon "Përditëso app-in e orës".
     */
    fun setSession(json: String?, now: Long = System.currentTimeMillis()) {
        when (val parsed = json?.let { WatchProtocol.parseResult(it) }) {
            null -> synchronized(this) { state.update(null, now) }
            is Parsed.Ok -> synchronized(this) { state.update(parsed.session, now) }
            is Parsed.TooNew -> synchronized(this) { state.updateTooNew(parsed.language, now) }
            Parsed.Broken -> return
        }
        if (!hasSession()) lastBpm = 0
        notifyChanged()
    }

    /** Seanca e harruar (3 orë pa ndryshim nga telefoni): shërbimi dhe ExerciseClient ndalen. */
    fun isStale(now: Long = System.currentTimeMillis()): Boolean = read { it.isStale(now) }

    fun setVisible(value: Boolean) {
        visible = value
        notifyChanged()
    }

    fun addListener(l: () -> Unit) {
        listeners.add(l)
    }

    fun removeListener(l: () -> Unit) {
        listeners.remove(l)
    }

    fun notifyChanged() {
        listeners.forEach { it() }
    }

    fun hasSession(): Boolean = read { it.session != null }

    /** Gjuha e telefonit kur e dimë (nga seanca ose nga mesazhi me version të ri), përndryshe null. */
    fun language(): String? = read { it.session?.language ?: it.tooNewLanguage }
}

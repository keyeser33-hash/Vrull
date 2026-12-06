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

    /** Gjendja e re nga telefoni: JSON i `/vrull/session`, ose null kur DataItem u fshi (seanca u mbyll). */
    fun setSession(json: String?) {
        val parsed = json?.let { WatchProtocol.parse(it) }
        synchronized(this) { state.update(parsed, System.currentTimeMillis()) }
        if (parsed == null) lastBpm = 0
        notifyChanged()
    }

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
}

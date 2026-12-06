package al.traininghub.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class WatchStateTest {
    private fun json(
        key: String = "s2",
        count: Int = 12,
        canSave: Boolean = true,
        rest: String = "null",
        step: String? = null,
        v: Int = 1,
        done: Boolean = false,
    ): String {
        val st = step ?: """{"key":"$key","title":"Back squat","weight":"62,5","weightUnit":"kg","count":$count,
            "unit":"","timed":false,"canSave":$canSave,"target":"8–12","set":2,"sets":4}"""
        return """{"v":$v,"sessionId":"x1","startedAt":1000,"step":$st,"done":$done,"doneTitle":"U ruajtën",
            "rest":$rest,"texts":{"save":"Ruaj setin","skipRest":"Kapërce pushimin","rest":"Pushimi","waiting":"Nis te telefoni",
            "choosePhone":"Zgjidhe te telefoni","lower":"Më pak","raise":"Më shumë","bpm":"bpm"},"language":"sq"}"""
    }

    private fun state(j: String, now: Long = 0L): WatchState {
        val s = WatchState()
        s.update(WatchProtocol.parse(j), now)
        return s
    }

    @Test fun parsesStep() {
        val s = WatchProtocol.parse(json())!!
        assertEquals("s2", s.step!!.key)
        assertEquals("62,5", s.step!!.weight)
        assertEquals(12, s.step!!.count)
        assertEquals("Ruaj setin", s.texts.save)
        assertNull(s.rest)
    }

    @Test fun nullWeightAndTargetStayNull() {
        val s = WatchProtocol.parse(
            json(step = """{"key":"a","title":"Plank","weight":null,"weightUnit":"kg","count":40,"unit":"s","timed":true,"canSave":true,"target":null,"set":1,"sets":3}"""),
        )!!
        assertNull(s.step!!.weight)
        assertNull(s.step!!.target)
        assertEquals(true, s.step!!.timed)
    }

    @Test fun rejectsBrokenAndNewerVersions() {
        assertNull(WatchProtocol.parse("{not json"))
        assertNull(WatchProtocol.parse(json(v = 2)))
        assertNotNull(WatchProtocol.parse(json(v = 1)))
    }

    @Test fun missingTextsFallBackToLanguage() {
        val s = WatchProtocol.parse("""{"v":1,"sessionId":"x","step":null,"done":false,"language":"en"}""")!!
        assertEquals("Save set", s.texts.save)
        assertNull(s.step)
    }

    @Test fun screens() {
        val st = WatchState()
        assertEquals(Screen.WAITING, st.screen(0))
        st.update(WatchProtocol.parse(json()), 0)
        assertEquals(Screen.SET, st.screen(0))
        st.update(WatchProtocol.parse(json(rest = """{"endsAt":60000,"title":"Squat"}""")), 0)
        assertEquals(Screen.REST, st.screen(1000))
        // Pushimi mbaroi, telefoni s'ka dërguar ende gjendjen e re: ora kalon te seti.
        assertEquals(Screen.SET, st.screen(60000))
        st.update(WatchProtocol.parse(json(step = "null", done = true)), 0)
        assertEquals(Screen.DONE, st.screen(0))
    }

    @Test fun restCountdown() {
        val st = state(json(rest = """{"endsAt":90000,"title":"x"}"""), now = 30000)
        assertEquals(60, st.restSecondsLeft(30000))
        assertEquals(60, st.restSecondsLeft(30001))
        assertEquals(1, st.restSecondsLeft(89500))
        assertEquals(0, st.restSecondsLeft(90000))
        assertEquals(0, st.restSecondsLeft(95000))
        assertEquals(1f, st.restFraction(30000), 0.001f)
        assertEquals(0.5f, st.restFraction(60000), 0.001f)
        assertEquals(0f, st.restFraction(100000), 0.001f)
    }

    @Test fun localAdjustUntilPhoneAnswers() {
        val st = state(json(count = 12))
        val a = st.adjust(raise = true)!!
        assertEquals(WatchAction("raise", "s2"), a)
        st.adjust(raise = true)
        assertEquals(14, st.displayCount())
        // Telefoni zbatoi vetëm njërën: ora tregon 13 + 1 që pret.
        st.update(WatchProtocol.parse(json(count = 13)), 0)
        assertEquals(14, st.displayCount())
        st.update(WatchProtocol.parse(json(count = 14)), 0)
        assertEquals(14, st.displayCount())
        st.adjust(raise = false)
        assertEquals(13, st.displayCount())
    }

    @Test fun newSetResetsLocalAdjust() {
        val st = state(json(key = "s2", count = 12))
        st.adjust(raise = true)
        st.update(WatchProtocol.parse(json(key = "s3", count = 10)), 0)
        assertEquals(10, st.displayCount())
    }

    @Test fun neverBelowZeroAndNoAdjustWhenPhoneMustChoose() {
        val st = state(json(count = 0))
        assertNull(st.adjust(raise = false))
        val blocked = state(json(canSave = false))
        assertNull(blocked.adjust(raise = true))
        assertNull(blocked.save(0))
    }

    @Test fun saveOncePerKey() {
        val st = state(json(key = "s2"))
        assertEquals(WatchAction("save", "s2"), st.save(0))
        assertNull(st.save(1000))
        // Telefoni ende s'e ka ndryshuar setin pas 15 s: lejohet një provë e re.
        assertEquals(WatchAction("save", "s2"), st.save(16000))
        st.update(WatchProtocol.parse(json(key = "s3")), 17000)
        assertEquals(WatchAction("save", "s3"), st.save(17001))
    }

    @Test fun skipRestOnlyDuringRest() {
        val st = state(json())
        assertNull(st.skipRest())
        st.update(WatchProtocol.parse(json(rest = """{"endsAt":9000,"title":"x"}""")), 0)
        assertEquals(WatchAction("skipRest", "s2"), st.skipRest())
    }

    @Test fun queueKeepsOneSavePerKeyAndFlushesInOrder() {
        val q = ActionQueue()
        q.add(WatchAction("raise", "s2"))
        q.add(WatchAction("save", "s2"))
        q.add(WatchAction("save", "s2"))
        q.add(WatchAction("raise", "s2"))
        assertEquals(3, q.size)
        val sent = mutableListOf<String>()
        // Lidhja kthehet, por dërgimi dështon te "save": ai dhe ato pas tij mbeten.
        fun flush(ok: (WatchAction) -> Boolean) {
            while (true) {
                val a = q.peek() ?: return
                if (!ok(a)) return
                sent.add(a.type)
                q.pop()
            }
        }
        flush { it.type != "save" }
        assertEquals(listOf("raise"), sent)
        assertEquals(2, q.size)
        flush { true }
        assertEquals(listOf("raise", "save", "raise"), sent)
        assertEquals(0, q.size)
    }

    @Test fun queueIsBounded() {
        val q = ActionQueue(maxSize = 3)
        repeat(10) { q.add(WatchAction("raise", "s$it")) }
        assertEquals(3, q.size)
    }

    @Test fun actionJson() {
        assertEquals("""{"type":"save","key":"s2"}""", WatchAction("save", "s2").toJson())
    }
}

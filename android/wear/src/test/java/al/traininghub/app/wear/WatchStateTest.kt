package al.traininghub.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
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

    private val plank = """{"key":"p1","title":"Plank","weight":null,"weightUnit":"kg","count":60,"unit":"s","timed":true,"canSave":true,"target":null,"set":1,"sets":3}"""

    private fun plankJson(count: Int) = json(step = plank.replace("\"count\":60", "\"count\":$count"))

    @Test fun plankPlusThreeTimesAddsFifteenSeconds() {
        val st = state(plankJson(60))
        repeat(3) { assertEquals(WatchAction("raise", "p1"), st.adjust(raise = true)) }
        assertEquals(75, st.displayCount())
        st.adjust(raise = false)
        assertEquals(70, st.displayCount())
    }

    @Test fun repsMoveByOneAndStayBetween1And999() {
        val st = state(json(count = 12))
        assertEquals(WatchAction("raise", "s2"), st.adjust(raise = true))
        st.adjust(raise = true)
        assertEquals(14, st.displayCount())
        assertEquals(WatchAction("lower", "s2"), st.adjust(raise = false))
        assertEquals(13, st.displayCount())
        val top = state(json(count = 999))
        assertNull(top.adjust(raise = true))
        assertEquals(999, top.displayCount())
    }

    @Test fun oneRepAndMinusSendsNothing() {
        val st = state(json(count = 1))
        assertNull(st.adjust(raise = false))
        assertEquals(1, st.displayCount())
        // Plank: 5 s është kufiri, 3600 s kufiri sipër.
        assertNull(state(plankJson(5)).adjust(raise = false))
        assertNull(state(plankJson(3600)).adjust(raise = true))
        assertEquals(3600, state(plankJson(3598)).also { it.adjust(raise = true) }.displayCount())
    }

    @Test fun adjustedMatchesPhoneRule() {
        assertEquals(5, WatchState.adjusted(true, 0, raise = true))
        assertEquals(5, WatchState.adjusted(true, 7, raise = false))
        assertEquals(1, WatchState.adjusted(false, 0, raise = true))
        assertEquals(1, WatchState.adjusted(false, 1, raise = false))
        assertEquals(999, WatchState.adjusted(false, 998, raise = true))
    }

    @Test fun phoneStateReplacesPrediction() {
        val st = state(plankJson(60))
        st.adjust(raise = true)
        st.adjust(raise = true)
        assertEquals(70, st.displayCount())
        // Plus nga njoftimi i telefonit (+5), për të njëjtin hap: telefoni është e vërteta, parashikimi hiqet.
        st.update(WatchProtocol.parse(plankJson(65)), 0)
        assertEquals(65, st.displayCount())
        st.adjust(raise = false)
        assertEquals(60, st.displayCount())
        st.update(WatchProtocol.parse(plankJson(65)), 0)
        assertEquals(65, st.displayCount())
    }

    @Test fun newSetResetsPrediction() {
        val st = state(json(key = "s2", count = 12))
        st.adjust(raise = true)
        st.update(WatchProtocol.parse(json(key = "s3", count = 10)), 0)
        assertEquals(10, st.displayCount())
    }

    @Test fun noAdjustWhenPhoneMustChoose() {
        val blocked = state(json(canSave = false))
        assertNull(blocked.adjust(raise = true))
        assertNull(blocked.save(0))
    }

    @Test fun saveOncePerKey() {
        val st = state(json(key = "s2"))
        assertEquals(WatchAction("save", "s2", at = 0L), st.save(0))
        assertNull(st.save(1000))
        // Telefoni ende s'e ka ndryshuar setin pas 15 s: lejohet një provë e re.
        assertEquals(WatchAction("save", "s2", at = 16000L), st.save(16000))
        st.update(WatchProtocol.parse(json(key = "s3")), 17000)
        assertEquals(WatchAction("save", "s3", at = 17001L), st.save(17001))
    }

    @Test fun skipRestOnlyDuringRest() {
        val st = state(json())
        assertNull(st.skipRest())
        st.update(WatchProtocol.parse(json(rest = """{"endsAt":9000,"title":"x"}""")), 0)
        // Mban fundin e pushimit që ora po tregon, që telefoni të dallojë një prekje të vonuar.
        assertEquals(WatchAction("skipRest", "s2", 9000L), st.skipRest())
        val o = org.json.JSONObject(st.skipRest()!!.toJson())
        assertEquals("skipRest", o.getString("type"))
        assertEquals(9000L, o.getLong("endsAt"))
    }

    @Test fun queueKeepsOneSavePerKeyAndFlushesInOrder() {
        val q = ActionQueue()
        q.add(WatchAction("raise", "s2"), 0)
        q.add(WatchAction("save", "s2"), 0)
        q.add(WatchAction("save", "s2"), 0)
        q.add(WatchAction("raise", "s2"), 0)
        assertEquals(3, q.size)
        val sent = mutableListOf<String>()
        // Lidhja kthehet, por dërgimi dështon te "save": ai dhe ato pas tij mbeten.
        fun flush(ok: (WatchAction) -> Boolean) {
            while (true) {
                val a = q.peek(0) ?: return
                if (!ok(a)) {
                    q.markFailed()
                    return
                }
                sent.add(a.type)
                q.pop(a)
            }
        }
        flush { it.type != "save" }
        assertEquals(listOf("raise"), sent)
        assertEquals(2, q.size)
        assertTrue(q.unreachable(0))
        flush { true }
        assertEquals(listOf("raise", "save", "raise"), sent)
        assertEquals(0, q.size)
        assertFalse(q.unreachable(1_000_000))
    }

    @Test fun unreachableAfterFiveSecondsOrFailedSend() {
        val q = ActionQueue()
        assertFalse(q.unreachable(0))
        q.add(WatchAction("save", "s2"), 1000)
        assertFalse(q.unreachable(5000))
        assertTrue(q.unreachable(6001))
        val a = q.peek(6001)!!
        q.pop(a)
        assertFalse(q.unreachable(6002))
        q.add(WatchAction("raise", "s2"), 10_000)
        q.markFailed()
        assertTrue(q.unreachable(10_001))
        // Radha zbrazet (p.sh. skipRest i vjetër hidhet): shenja e dështimit shuhet.
        val q2 = ActionQueue()
        q2.add(WatchAction("skipRest", "s2", 1L), 0)
        q2.markFailed()
        assertNull(q2.peek(5_001))
        assertFalse(q2.unreachable(5_001))
    }

    @Test fun staleSkipRestIsDroppedButSaveStays() {
        val q = ActionQueue()
        q.add(WatchAction("skipRest", "s2", 9000L), 0)
        q.add(WatchAction("save", "s2"), 0)
        assertEquals("skipRest", q.peek(5_000)!!.type)
        assertEquals("save", q.peek(5_001)!!.type)
        assertEquals(1, q.size)
    }

    @Test fun queueSurvivesConcurrentUse() {
        val q = ActionQueue(maxSize = 10_000)
        val producer = Thread { repeat(5_000) { q.add(WatchAction("raise", "k$it"), 0) } }
        var popped = 0
        val consumer = Thread {
            while (popped < 5_000) {
                val a = q.peek(0)
                if (a != null) {
                    q.pop(a)
                    popped++
                }
            }
        }
        producer.start(); consumer.start()
        producer.join(10_000); consumer.join(10_000)
        assertEquals(5_000, popped)
        assertEquals(0, q.size)
    }

    @Test fun queueIsBounded() {
        val q = ActionQueue(maxSize = 3)
        repeat(10) { q.add(WatchAction("raise", "s$it")) }
        assertEquals(3, q.size)
    }

    @Test fun actionJson() {
        // Radha e çelësave te org.json s'është e garantuar: krahasohen fushat.
        val o = org.json.JSONObject(WatchAction("save", "s2").toJson())
        // `keySet()` nuk ekziston te org.json i Android-it, që del para org.json:json në classpath-in e provave
        assertEquals(setOf("type", "key"), o.keys().asSequence().toSet())
        assertEquals("s2", o.getString("key"))
    }

    @Test fun saveCarriesTheTapTime() {
        // Telefoni e merr orën e prekjes, jo të mbërritjes (V247): mesazhi mund të presë në radhë.
        val o = org.json.JSONObject(state(json(), now = 0).save(12_345L)!!.toJson())
        assertEquals(12_345L, o.getLong("at"))
    }

    @Test fun staleAfterThreeHoursWithoutPhoneChange() {
        val h = 60 * 60 * 1000L
        val st = state(json(), now = 0)
        assertFalse(st.isStale(3 * h - 1))
        assertEquals(1L, st.staleInMs(3 * h - 1))
        assertTrue(st.isStale(3 * h))
        // Të njëjtën gjendje e rilexon app-i (onResume): s'është ndryshim, ora ngelet e harruar.
        st.update(WatchProtocol.parse(json()), 4 * h)
        assertTrue(st.isStale(4 * h))
        // Gjendje e re nga telefoni: çelet.
        st.update(WatchProtocol.parse(json(count = 13)), 4 * h)
        assertFalse(st.isStale(4 * h))
        assertTrue(st.isStale(7 * h))
        st.update(null, 7 * h)
        assertFalse(st.isStale(100 * h))
        assertNull(st.staleInMs(0))
    }

    @Test fun newerProtocolAsksToUpdateWatchApp() {
        val newer = """{"v":2,"language":"en","sessionId":"x"}"""
        val r = WatchProtocol.parseResult(newer) as Parsed.TooNew
        assertEquals(2, r.version)
        assertEquals("en", r.language)
        val st = state(json())
        st.updateTooNew(r.language, 5)
        assertEquals(Screen.UPDATE, st.screen(5))
        assertEquals("Update the watch app", WatchTexts.updateWatchApp(st.tooNewLanguage))
        assertEquals("Përditëso app-in e orës", WatchTexts.updateWatchApp("sq"))
        // Pa language të lexueshme: null (gjuha e sistemit).
        assertNull((WatchProtocol.parseResult("""{"v":9}""") as Parsed.TooNew).language)
        // Një gjendje e vlefshme e kthen.
        st.update(WatchProtocol.parse(json()), 6)
        assertEquals(Screen.SET, st.screen(6))
    }

    @Test fun setLineFromPhoneTextsWithFallback() {
        val phone = WatchProtocol.parse(json())!!
        assertEquals("Seti 2 nga 4", phone.texts.setLine(2, 4))
        val custom = WatchProtocol.parse(
            json().replace("\"bpm\":\"bpm\"", "\"bpm\":\"bpm\",\"setOf\":\"Set {set}/{sets}\""),
        )!!
        assertEquals("Set 3/5", custom.texts.setLine(3, 5))
        val en = WatchProtocol.parse("""{"v":1,"sessionId":"x","language":"en"}""")!!
        assertEquals("Set 1 of 2", en.texts.setLine(1, 2))
    }

    @Test fun fixtureSession() {
        val text = javaClass.getResourceAsStream("/session-v1.json")!!.bufferedReader().readText()
        val s = WatchProtocol.parse(text)!!
        assertEquals(1, s.version)
        assertEquals("sess-2026-12-06-a", s.sessionId)
        assertEquals(1796540000000L, s.startedAt)
        val step = s.step!!
        assertEquals("slot-7:set-2", step.key)
        assertEquals("Back squat", step.title)
        assertEquals("62,5", step.weight)
        assertEquals("kg", step.weightUnit)
        assertEquals(12, step.count)
        assertEquals("përsëritje", step.unit)
        assertFalse(step.timed)
        assertTrue(step.canSave)
        assertEquals("8–12", step.target)
        assertEquals(2, step.set)
        assertEquals(4, step.sets)
        assertFalse(s.done)
        assertEquals("Hap Vrull për setin tjetër", s.doneTitle)
        assertEquals(1796540090000L, s.rest!!.endsAt)
        assertEquals("Pushimi", s.rest!!.title)
        assertEquals("Më pak përsëritje", s.texts.lower)
        assertEquals("Më shumë përsëritje", s.texts.raise)
        assertEquals("Seti 2 nga 4", s.texts.setLine(step.set, step.sets))
        assertEquals("sq", s.language)
    }
}

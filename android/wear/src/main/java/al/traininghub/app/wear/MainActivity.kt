package al.traininghub.app.wear

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.TextView
import kotlin.math.abs

/** Një aktivitet me katër gjendje: pa seancë, seti, pushimi, të gjitha u ruajtën (plus kërkesa e lejes së zemrës). */
class MainActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            render()
            handler.postDelayed(this, 250L)
        }
    }
    private val storeListener: () -> Unit = { handler.post { render() } }
    private var rotary = 0f

    private lateinit var root: View
    private lateinit var panelWait: View
    private lateinit var panelPerm: View
    private lateinit var panelSet: View
    private lateinit var panelRest: View
    private lateinit var panelDone: View
    private lateinit var textWait: TextView
    private lateinit var textPerm: TextView
    private lateinit var buttonPerm: Button
    private lateinit var textTitle: TextView
    private lateinit var textInfo: TextView
    private lateinit var textDetail: TextView
    private lateinit var textCount: TextView
    private lateinit var buttonMinus: Button
    private lateinit var buttonPlus: Button
    private lateinit var textChoose: TextView
    private lateinit var buttonSave: Button
    private lateinit var ring: RestRingView
    private lateinit var textRestLabel: TextView
    private lateinit var textRestSeconds: TextView
    private lateinit var buttonSkip: Button
    private lateinit var textDone: TextView
    private lateinit var textOffline: TextView
    private lateinit var textSensor: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        root = findViewById(R.id.root)
        panelWait = findViewById(R.id.panel_wait)
        panelPerm = findViewById(R.id.panel_perm)
        panelSet = findViewById(R.id.panel_set)
        panelRest = findViewById(R.id.panel_rest)
        panelDone = findViewById(R.id.panel_done)
        textWait = findViewById(R.id.text_wait)
        textPerm = findViewById(R.id.text_perm)
        buttonPerm = findViewById(R.id.button_perm)
        textTitle = findViewById(R.id.text_title)
        textInfo = findViewById(R.id.text_info)
        textDetail = findViewById(R.id.text_detail)
        textCount = findViewById(R.id.text_count)
        buttonMinus = findViewById(R.id.button_minus)
        buttonPlus = findViewById(R.id.button_plus)
        textChoose = findViewById(R.id.text_choose)
        buttonSave = findViewById(R.id.button_save)
        ring = findViewById(R.id.ring)
        textRestLabel = findViewById(R.id.text_rest_label)
        textRestSeconds = findViewById(R.id.text_rest_seconds)
        buttonSkip = findViewById(R.id.button_skip)
        textDone = findViewById(R.id.text_done)
        textOffline = findViewById(R.id.text_offline)
        textSensor = findViewById(R.id.text_sensor)
        textSensor.setOnClickListener { openAppSettings() }

        buttonMinus.setOnClickListener { adjust(raise = false) }
        buttonPlus.setOnClickListener { adjust(raise = true) }
        buttonSave.setOnClickListener { send(WatchStore.read { it.save(System.currentTimeMillis()) }) }
        buttonSkip.setOnClickListener { send(WatchStore.read { it.skipRest() }) }
        buttonPerm.setOnClickListener { requestPermissions(Perms.toRequest(), REQUEST_PERMS) }

        // Kurora: AXIS_SCROLL negativ = në drejtim të akrepave (si te Compose: -AXIS_SCROLL), pra më shumë.
        root.isFocusableInTouchMode = true
        root.setOnGenericMotionListener { v, event ->
            if (event.action == MotionEvent.ACTION_SCROLL && event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
                rotary += -event.getAxisValue(MotionEvent.AXIS_SCROLL)
                while (abs(rotary) >= ROTARY_NOTCH) {
                    val raise = rotary > 0
                    rotary += if (raise) -ROTARY_NOTCH else ROTARY_NOTCH
                    if (adjust(raise)) v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                }
                true
            } else {
                false
            }
        }

        Bridging.sync(this)
    }

    override fun onResume() {
        super.onResume()
        root.requestFocus()
        WatchStore.addListener(storeListener)
        WatchStore.setVisible(true)
        // E vërteta është DataItem-i: pas rihapjes ose nisjes së procesit rilexohet, pastaj niset shërbimi.
        PhoneLink.refresh(this) { runOnUiThread { SessionService.sync(this) } }
        PhoneLink.flush(this)
        // Versioni i orës te telefoni: çdo herë që hapet app-i (jo vetëm te onCreate, që nuk përsëritet kur rikthehet).
        PhoneLink.hello(this)
        handler.post(tick)
    }

    override fun onPause() {
        handler.removeCallbacks(tick)
        WatchStore.removeListener(storeListener)
        WatchStore.setVisible(false)
        super.onPause()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQUEST_PERMS) return
        // Vetëm një refuzim i vërtetë (V247): një dialog i ndërprerë kthen lista bosh, dhe ora pyet përsëri.
        val heart = permissions.indexOf(Perms.heart)
        if (grantResults.getOrNull(heart) == PackageManager.PERMISSION_DENIED) {
            prefs().edit().putBoolean(KEY_ASKED, true).apply()
        }
        // Me lejen niset shërbimi (dhe zemra); përjashtimin e njoftimit të pushimit e vendos vetë shërbimi kur niset.
        SessionService.sync(this)
        render()
    }

    private fun openAppSettings() {
        try {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
        } catch (e: ActivityNotFoundException) {
            // Një orë pa këtë faqe: leja jepet te cilësimet e saj.
        }
    }

    private fun prefs() = getSharedPreferences("watch", Context.MODE_PRIVATE)

    private fun send(action: WatchAction?) {
        if (action == null) return
        PhoneLink.act(this, action)
        render()
    }

    private fun adjust(raise: Boolean): Boolean {
        val action = WatchStore.read { it.adjust(raise) } ?: return false
        send(action)
        return true
    }

    private fun render() {
        val now = System.currentTimeMillis()
        val view = WatchStore.read { st ->
            ViewState(st.session, st.screen(now), st.displayCount(), st.restSecondsLeft(now), st.restFraction(now))
        }
        val session = view.session
        // Gjuha e telefonit kur e dimë; përndryshe tekstet vijnë nga burimet e orës (gjuha e sistemit).
        val language = WatchStore.language()
        val texts = session?.texts ?: WatchTexts.forLanguage(language ?: java.util.Locale.getDefault().language)
        val missing = !Perms.hasHeart(this)
        val refused = prefs().getBoolean(KEY_ASKED, false)
        val needPerm = session != null && missing && !refused

        val shown = when {
            view.screen == Screen.UPDATE -> panelWait
            needPerm -> panelPerm
            view.screen == Screen.SET -> panelSet
            view.screen == Screen.REST -> panelRest
            view.screen == Screen.DONE -> panelDone
            else -> panelWait
        }
        for (p in listOf(panelWait, panelPerm, panelSet, panelRest, panelDone)) {
            p.visibility = if (p === shown) View.VISIBLE else View.GONE
        }

        when (shown) {
            panelWait -> textWait.text = when {
                view.screen == Screen.UPDATE ->
                    language?.let { WatchTexts.updateWatchApp(it) } ?: getString(R.string.update_watch_app)
                session == null -> language?.let { texts.waiting } ?: getString(R.string.waiting)
                else -> texts.waiting
            }
            panelPerm -> {
                textPerm.text = language?.let { WatchTexts.heartPermission(it) } ?: getString(R.string.heart_permission)
                buttonPerm.text = language?.let { WatchTexts.allow(it) } ?: getString(R.string.allow)
            }
            panelSet -> {
                val step = session!!.step!!
                textTitle.text = step.title
                val bpm = if (WatchStore.lastBpm > 0) " · ${WatchStore.lastBpm} ${texts.bpm}" else ""
                textInfo.text = texts.setLine(step.set, step.sets) + bpm
                val detail = listOfNotNull(
                    step.weight?.let { "$it ${step.weightUnit} ×" },
                    step.unit.takeIf { it.isNotBlank() },
                ).joinToString(" ")
                textDetail.text = detail
                textDetail.visibility = if (detail.isEmpty()) View.GONE else View.VISIBLE
                textCount.text = view.count.toString()
                buttonMinus.contentDescription = texts.lower
                buttonPlus.contentDescription = texts.raise
                // Kur pesha duhet zgjedhur te app-i, ora nuk ruan: "Zgjidhe te telefoni".
                val canSave = step.canSave
                buttonSave.visibility = if (canSave) View.VISIBLE else View.GONE
                textChoose.visibility = if (canSave) View.GONE else View.VISIBLE
                buttonMinus.isEnabled = canSave
                buttonPlus.isEnabled = canSave
                buttonSave.text = texts.save
                textChoose.text = texts.choosePhone
            }
            panelRest -> {
                textRestLabel.text = texts.rest
                textRestSeconds.text = view.restSeconds.toString()
                ring.fraction = view.restFraction
                buttonSkip.text = texts.skipRest
            }
            panelDone -> textDone.text = session?.doneTitle.orEmpty()
        }

        // Prekja pret më shumë se ~5 s ose dërgimi dështoi: përdoruesi sheh pse "Ruaj setin" i dytë nuk bën asgjë.
        val offline = WatchStore.queue.unreachable(now)
        textOffline.visibility = if (offline) View.VISIBLE else View.GONE
        if (offline) textOffline.text = language?.let { WatchTexts.phoneUnreachable(it) } ?: getString(R.string.phone_unreachable)
        // Pas refuzimit sistemi s'pyet më: një rresht i vogël te cilësimet, sa kohë leja mungon (njëri rresht në një kohë).
        val sensor = missing && refused && !offline
        textSensor.visibility = if (sensor) View.VISIBLE else View.GONE
        if (sensor) textSensor.text = language?.let { WatchTexts.allowSensor(it) } ?: getString(R.string.allow_sensor)
    }

    private class ViewState(
        val session: WatchSession?,
        val screen: Screen,
        val count: Int,
        val restSeconds: Int,
        val restFraction: Float,
    )

    private companion object {
        const val REQUEST_PERMS = 7
        const val KEY_ASKED = "perms_asked"
        const val ROTARY_NOTCH = 1f
    }
}

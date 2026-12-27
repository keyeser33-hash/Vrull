package al.traininghub.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.annotation.Nullable;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Nga cepi në cep, si në Android 15+; Capacitor (SystemBars) jep hapësirat e sigurta.
        // Thirret para super.onCreate, si te dokumentimi i Android-it. Dritarja krijohet këtu me
        // temën e nisjes, prandaj ajo deklaron vetë që nuk ka shirit veprimesh (styles.xml).
        EdgeToEdge.enable(this);
        // Para super.onCreate, ku plugin-et lexojnë intent-in e nisjes.
        dropReplayedOpen(getIntent(), savedInstanceState != null);
        // Plugin-et lokale regjistrohen para super.onCreate, ku krijohet ura me WebView-në.
        registerPlugin(WindowBackgroundPlugin.class);
        registerPlugin(BatteryPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(MusicPlugin.class);
        registerPlugin(SessionNotificationPlugin.class);
        registerPlugin(RemindersPlugin.class);
        registerPlugin(GalleryPlugin.class);
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(WatchPlugin.class);
        registerPlugin(LocalMusicPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(KeepAwakePlugin.class);
        super.onCreate(savedInstanceState);
    }

    /**
     * Një prekje e widget-it, e njoftimit të seancës ose e një rikujtuesi vepron një herë (V247). Kur Android-i e
     * rindërton aktivitetin (pasi vrau procesin) ose e hap nga lista e të fundit, ai jep përsëri intent-in e
     * nisjes: pa këtë, "Fillo" i djeshëm do të niste një stërvitje sot. Një prekje e re vjen veçmas, te onNewIntent.
     */
    private static void dropReplayedOpen(@Nullable Intent intent, boolean restored) {
        if (intent == null) return;
        if (!restored && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) return;
        String action = intent.getAction();
        if (HomeWidgetProvider.ACTION_OPEN.equals(action)
            || SessionNotifier.ACTION_OPEN.equals(action)
            || ReminderNotifier.ACTION_OPEN.equals(action)) {
            intent.setAction(Intent.ACTION_MAIN);
        }
    }
}

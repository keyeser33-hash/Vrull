package al.traininghub.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import androidx.annotation.Nullable;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * Shkurtoret e ikonës (V193, res/xml/shortcuts.xml): një hap pa pamje mes launcher-it dhe app-it. Android-i e nis çdo
 * shkurtore statike me FLAG_ACTIVITY_CLEAR_TASK: drejt te MainActivity ajo do ta mbyllte faqen e hapur (një stërvitje
 * në mes) dhe do ta ngarkonte WebView-në nga e para. Ky aktivitet ka detyrën e vet (`taskAffinity=""` te manifesti),
 * ndaj pastrohet vetëm ajo; prej këtu MainActivity (singleTask) del përpara siç ishte dhe e merr prekjen te
 * `onNewIntent`, ose nis kur app-i ishte i mbyllur. Çfarë hap çdo veprim e vendos JS-i (openRoute,
 * src/widget/widget-sync.ts), përmes HomeWidgetPlugin si butoni i widget-it.
 */
public class ShortcutActivity extends Activity {

    /** Veprimi i shkurtores; e njëjta vlerë si id-ja e saj. */
    static final String EXTRA_SHORTCUT = "vrull.shortcut";
    /** Vetëm këto pranohen: aktiviteti është i hapur për launcher-in, pra edhe për app-et e tjera (SHORTCUT_ACTIONS te JS-i). */
    private static final Set<String> ACTIONS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList("start", "food", "weigh", "photo")));

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent from = getIntent();
        String action = from == null ? null : from.getStringExtra(EXTRA_SHORTCUT);
        if (action != null && ACTIONS.contains(action)) {
            startActivity(
                new Intent(this, MainActivity.class)
                    .setAction(HomeWidgetProvider.ACTION_OPEN)
                    .putExtra(HomeWidgetProvider.EXTRA_ACTION, action)
                    // Vula e bën prekjen të vlejë një herë: HomeWidgetPlugin.take().
                    .putExtra(ReminderNotifier.EXTRA_STAMP, System.currentTimeMillis())
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            );
        }
        // Theme.NoDisplay e kërkon mbylljen para se të mbarojë onResume.
        finish();
    }
}

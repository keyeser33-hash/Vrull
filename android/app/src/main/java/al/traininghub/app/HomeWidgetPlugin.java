package al.traininghub.app;

import android.content.Intent;
import androidx.annotation.Nullable;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Ura e widget-it "Vrull sot" (V155) me JS-in (src/lib/home-widget.ts). Pamja, radha e gotave dhe vizatimi jetojnë te
 * HomeWidgetProvider, që punon edhe pa këtë plugin; plugin-i i përcjell, i thotë JS-it kur vjen një "+250 ml" ("action")
 * dhe mban prekjen e widget-it ("start", "resume", "open", "nutrition" te "Uji dhe proteina", V255) ose shkurtoren e
 * ikonës ("start", "food", "weigh", "photo", V193, nga ShortcutActivity) deri sa JS-i ta marrë një herë (`consumeOpen`).
 */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    @Nullable
    private static volatile HomeWidgetPlugin instance;

    /** Butoni i widget-it ose shkurtorja që hapi app-in, deri sa JS-i ta marrë. */
    @Nullable
    private String openAction;

    @Override
    public void load() {
        instance = this;
        // Nisja nga widget-i ose nga një shkurtore me app-in të mbyllur: intent-i i aktivitetit.
        if (getActivity() != null) take(getActivity().getIntent(), false);
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    static void emitTap() {
        HomeWidgetPlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("action", new JSObject());
    }

    @PluginMethod
    public void update(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        JSArray ack = call.getArray("ack");
        if (snapshot == null) {
            call.reject("Mungon pamja e widget-it", "INVALID");
            return;
        }
        Set<String> ids = new HashSet<>();
        for (int i = 0; ack != null && i < ack.length(); i++) ids.add(ack.optString(i));
        try {
            HomeWidgetProvider.update(getContext(), new JSONObject(snapshot.toString()), ids);
        } catch (JSONException e) {
            call.reject("Pamja e widget-it nuk u lexua", "INVALID");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("taps", new JSArray(HomeWidgetProvider.pending(getContext()).toString()));
            call.resolve(result);
        } catch (JSONException e) {
            call.reject("Radha nuk u lexua", "QUEUE");
        }
    }

    @PluginMethod
    public void consumeOpen(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (this) {
            result.put("action", openAction == null ? JSONObject.NULL : openAction);
            openAction = null;
        }
        call.resolve(result);
    }

    /** Prekja me app-in të hapur ose në sfond (aktiviteti singleTask merr intent-in e ri). */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        take(intent, true);
    }

    private void take(@Nullable Intent intent, boolean notify) {
        if (intent == null || !HomeWidgetProvider.ACTION_OPEN.equals(intent.getAction())) return;
        String action = intent.getStringExtra(HomeWidgetProvider.EXTRA_ACTION);
        // Një rikrijim i aktivitetit (p.sh. rrotullimi) nuk e hap sërish.
        intent.setAction(Intent.ACTION_MAIN);
        // As kthimi nga app-et e fundit pasi sistemi vrau procesin, kur aktiviteti merr përsëri intent-in e nisjes: pa këtë,
        // "Fillo stërvitjen" e djeshme do të niste një stërvitje sot. Vulën e ka shkurtorja, që ndërton një intent për çdo prekje;
        // widget-i nuk e ka, sepse PendingIntent-i i tij është i njëjti për çdo prekje dhe e dyta do të hidhej.
        if (!ReminderNotifier.takeOpen(getContext(), intent.getLongExtra(ReminderNotifier.EXTRA_STAMP, 0))) return;
        synchronized (this) {
            openAction = action == null ? HomeWidgetState.ACTION_OPEN : action;
        }
        if (notify) notifyListeners("open", new JSObject());
    }
}

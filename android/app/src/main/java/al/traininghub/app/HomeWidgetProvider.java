package al.traininghub.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import androidx.annotation.Nullable;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget-i "Vrull sot" (V155, SPEC §0.3v): stërvitja e sotme, proteina që mbetet dhe uji, me butonin kryesor në prush
 * ("Fillo", "Vazhdo" ose "Hap") dhe "+250 ml". Pamjen e jep JS-i (HomeWidgetPlugin.update) dhe ruhet te
 * SharedPreferences ("vrull_widget"), që widget-i të vizatohet edhe me procesin e vrarë. "+250 ml" është një broadcast i
 * qartë këtu: prekja ruhet në radhë, widget-i e tregon menjëherë (HomeWidgetState), dhe JS-i e zbaton një herë kur
 * jeton (src/widget/widget-sync.ts), si setet nga njoftimi i seancës (V2-E1-08). Madhësia: e ngushtë nën 200 dp
 * (2 × 2), e gjerë sipër (deri 4 × 2); nga Android 12 launcher-i zgjedh vetë mes dy pamjeve.
 *
 * <p>Pamja dhe radha janë edhe të widget-it të vogël "Uji dhe proteina" (V255, FuelWidgetProvider): çdo rivizatim kalon
 * nga {@link #renderAll}, që i vizaton të dy.
 */
public class HomeWidgetProvider extends AppWidgetProvider {

    static final String ACTION_WATER = "al.traininghub.app.widget.WATER";
    static final String ACTION_REFRESH = "al.traininghub.app.widget.REFRESH";
    /** Prekja që hap app-in; `EXTRA_ACTION`: "start", "resume" ose "open" nga widget-i, ose shkurtorja (ShortcutActivity, V193). */
    static final String ACTION_OPEN = "al.traininghub.app.widget.OPEN";
    static final String EXTRA_ACTION = "vrull.widget.action";

    private static final String PREFS = "vrull_widget";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_QUEUE = "queue";
    private static final int MAX_QUEUE = 100;
    /** Nën këtë gjerësi (dp) widget-i është i ngushtë (2 × 2). */
    private static final int WIDE_MIN_DP = 200;

    private static final int REQUEST_OPEN = 7100;
    private static final int REQUEST_START = 7101;
    private static final int REQUEST_RESUME = 7102;
    private static final int REQUEST_WATER = 7103;
    private static final int REQUEST_REFRESH = 7104;
    private static final int REQUEST_NUTRITION = 7105;

    private static final Object LOCK = new Object();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        renderAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id, view(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ACTION_WATER.equals(action)) {
            addWater(context);
            return;
        }
        if (ACTION_REFRESH.equals(action)) {
            renderAll(context);
            return;
        }
        super.onReceive(context, intent);
    }

    // ---- Radha dhe pamja, për HomeWidgetPlugin -----------------------------------------------

    /** "+250 ml" i widget-it ose i pllakës: prekja hyn në radhë, widget-i e tregon menjëherë, dhe JS-i merr vesh kur jeton. */
    static void addWater(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONObject snapshot = snapshot(prefs);
            JSONObject tap = new JSONObject();
            try {
                tap.put("id", UUID.randomUUID().toString());
                tap.put("ml", snapshot == null ? 250 : snapshot.optInt("waterMl", 250));
                tap.put("at", System.currentTimeMillis());
            } catch (JSONException e) {
                return;
            }
            JSONArray queue = array(prefs.getString(KEY_QUEUE, null));
            queue.put(tap);
            while (queue.length() > MAX_QUEUE) queue.remove(0);
            prefs.edit().putString(KEY_QUEUE, queue.toString()).commit();
        }
        renderAll(context);
        HomeWidgetPlugin.emitTap();
    }

    /** Pamja e re nga JS-i dhe gotat që ajo ka tashmë te uji, në një hap; pastaj vizatohet çdo widget. */
    static void update(Context context, JSONObject snapshot, Set<String> applied) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray queue = array(prefs.getString(KEY_QUEUE, null));
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject tap = queue.optJSONObject(i);
                if (tap != null && !applied.contains(tap.optString("id"))) kept.put(tap);
            }
            prefs.edit().putString(KEY_SNAPSHOT, snapshot.toString()).putString(KEY_QUEUE, kept.toString()).commit();
        }
        renderAll(context);
    }

    static JSONArray pending(Context context) {
        synchronized (LOCK) {
            return array(prefs(context).getString(KEY_QUEUE, null));
        }
    }

    /** Uji i ditës për pllakën e panelit të shpejtë (V247); shih HomeWidgetState.tileTotal. */
    @Nullable
    static String tileTotal(Context context) {
        JSONObject snapshot;
        JSONArray queue;
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            snapshot = snapshot(prefs);
            queue = array(prefs.getString(KEY_QUEUE, null));
        }
        return HomeWidgetState.tileTotal(snapshot, withReminderGlasses(context, queue), System.currentTimeMillis());
    }

    /**
     * Radha e widget-it dhe gotat "Piva një gotë" të rikujtuesve që presin (V247), me ditën e tyre: JS-i i regjistron
     * te dita e njoftimit, jo sipas orës së prekjes.
     */
    private static JSONArray withReminderGlasses(Context context, JSONArray taps) {
        JSONArray reminders = ReminderNotifier.pending(context);
        for (int i = 0; i < reminders.length(); i++) {
            JSONObject entry = reminders.optJSONObject(i);
            JSONObject data = entry == null ? null : entry.optJSONObject("data");
            if (data == null || !"drank".equals(entry.optString("action"))) continue;
            try {
                taps.put(new JSONObject().put("ml", data.optInt("ml", 250)).put("date", data.optString("date")));
            } catch (JSONException ignored) {
                // Emrat janë fiksë: put nuk dështon.
            }
        }
        return taps;
    }

    // ---- Vizatimi -------------------------------------------------------------------------------

    /** Çdo widget i të dy llojeve, nga e njëjta pamje: thirret pas çdo ndryshimi të pamjes, të radhës ose të ditës. */
    static void renderAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] home = ids(context, manager, HomeWidgetProvider.class);
        int[] fuel = ids(context, manager, FuelWidgetProvider.class);
        if (home.length == 0 && fuel.length == 0) return;
        HomeWidgetState.View view = view(context);
        for (int id : home) render(context, manager, id, view);
        for (int id : fuel) FuelWidgetProvider.render(context, manager, id, view);
        scheduleRefresh(context, view.until);
    }

    private static int[] ids(Context context, AppWidgetManager manager, Class<? extends AppWidgetProvider> provider) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
        return ids == null ? new int[0] : ids;
    }

    static HomeWidgetState.View view(Context context) {
        JSONObject snapshot;
        JSONArray queue;
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            snapshot = snapshot(prefs);
            queue = array(prefs.getString(KEY_QUEUE, null));
        }
        HomeWidgetState.Defaults defaults = new HomeWidgetState.Defaults(
            context.getString(R.string.widget_home_label),
            context.getString(R.string.widget_open_app),
            context.getString(R.string.widget_open),
            context.getString(R.string.widget_water_add),
            context.getString(R.string.widget_water_add_short),
            context.getString(R.string.widget_water_spoken)
        );
        return HomeWidgetState.view(snapshot, withReminderGlasses(context, queue), System.currentTimeMillis(), defaults);
    }

    private static void render(Context context, AppWidgetManager manager, int id, HomeWidgetState.View view) {
        RemoteViews small = build(context, view, false);
        RemoteViews wide = build(context, view, true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Launcher-i zgjedh pamjen sipas madhësisë që ka widget-i në çdo çast (edhe gjatë ndryshimit të madhësisë).
            Map<SizeF, RemoteViews> sizes = new HashMap<>();
            sizes.put(new SizeF(110f, 110f), small);
            sizes.put(new SizeF((float) WIDE_MIN_DP, 110f), wide);
            manager.updateAppWidget(id, new RemoteViews(sizes));
            return;
        }
        Bundle options = manager.getAppWidgetOptions(id);
        int width = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        manager.updateAppWidget(id, width > 0 && width < WIDE_MIN_DP ? small : wide);
    }

    private static RemoteViews build(Context context, HomeWidgetState.View view, boolean wide) {
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_home_wide : R.layout.widget_home_small);
        if (wide) views.setTextViewText(R.id.widget_label, view.label);
        views.setTextViewText(R.id.widget_title, view.title);
        line(views, R.id.widget_protein, view.protein);
        line(views, R.id.widget_water, view.water);
        views.setTextViewText(R.id.widget_action, view.actionLabel);
        views.setContentDescription(R.id.widget_action, view.actionLabel);
        views.setViewVisibility(R.id.widget_water_add, view.water == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_water_add, wide ? view.waterLabel : view.waterShort);
        views.setContentDescription(R.id.widget_water_add, view.waterSpoken);
        views.setOnClickPendingIntent(android.R.id.background, openIntent(context, HomeWidgetState.ACTION_OPEN));
        views.setOnClickPendingIntent(R.id.widget_action, openIntent(context, view.action));
        views.setOnClickPendingIntent(R.id.widget_water_add, waterIntent(context));
        return views;
    }

    static void line(RemoteViews views, int id, @Nullable String text) {
        views.setViewVisibility(id, text == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(id, text == null ? "" : text);
    }

    /** Çdo veprim ka kodin e vet: me të njëjtin kod, PendingIntent-i i fundit do t'ua ndryshonte veprimin të tjerëve. */
    static PendingIntent openIntent(Context context, String action) {
        int request;
        switch (action) {
            case HomeWidgetState.ACTION_START:
                request = REQUEST_START;
                break;
            case HomeWidgetState.ACTION_RESUME:
                request = REQUEST_RESUME;
                break;
            case HomeWidgetState.ACTION_NUTRITION:
                request = REQUEST_NUTRITION;
                break;
            default:
                request = REQUEST_OPEN;
                break;
        }
        Intent intent = new Intent(context, MainActivity.class).setAction(ACTION_OPEN).putExtra(EXTRA_ACTION, action);
        return PendingIntent.getActivity(context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** "+250 ml" i të dy widget-eve: i njëjti broadcast, e njëjta radhë. */
    static PendingIntent waterIntent(Context context) {
        return broadcast(context, ACTION_WATER, REQUEST_WATER);
    }

    private static PendingIntent broadcast(Context context, String action, int request) {
        Intent intent = new Intent(context, HomeWidgetProvider.class).setAction(action);
        return PendingIntent.getBroadcast(context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * Fundi i pjesës (mesnata, ndërrimi i ditës së ushqimit): një alarm jo i saktë, pa zgjuar telefonin, e vizaton
     * widget-in përsëri kur vjen; rifreskimi periodik i sistemit (30 min) mbetet rezerva.
     */
    private static void scheduleRefresh(Context context, long until) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent intent = broadcast(context, ACTION_REFRESH, REQUEST_REFRESH);
        if (until == Long.MAX_VALUE || until <= System.currentTimeMillis()) {
            alarms.cancel(intent);
            return;
        }
        alarms.set(AlarmManager.RTC, until, intent);
    }

    // ---- Ndihmës ----------------------------------------------------------------------------------

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @Nullable
    private static JSONObject snapshot(SharedPreferences prefs) {
        String value = prefs.getString(KEY_SNAPSHOT, null);
        if (value == null) return null;
        try {
            return new JSONObject(value);
        } catch (JSONException e) {
            return null;
        }
    }

    private static JSONArray array(@Nullable String value) {
        if (value == null) return new JSONArray();
        try {
            return new JSONArray(value);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}

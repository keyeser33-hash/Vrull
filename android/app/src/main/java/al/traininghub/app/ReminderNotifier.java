package al.traininghub.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Rikujtuesit e zgjuar (V37, V2-E2-08). JS-i planifikon 7 ditët e ardhshme (reminders/plan.ts) dhe ia
 * jep listën plugin-it (RemindersPlugin); këtu ruhet te SharedPreferences ("vrull_reminders"), çdo
 * rikujtues merr alarmin e vet dhe, kur bie, njoftimin me butonat e tij ("Hëngra si në plan", "Shty
 * 30 min", "Piva një gotë", "E mora", "Po, sot"/"Jo, …"). Butonat janë PendingIntent broadcast të qarta
 * (si SessionActionReceiver), që punojnë me ekran të kyçur dhe kur procesi është vrarë: prekja ruhet
 * në radhë, njoftimi bëhet "… u regjistrua" me "Kthe mbrapsht", dhe JS-i e zbaton sapo jeton. "Shty
 * 30 min" e sjell njoftimin sërish pas 30 minutash pa hapur app-in. Ditari i njoftimeve të shfaqura
 * (u prekën apo jo) i duhet JS-it për heshtjen pas 3 ditëve të injoruara.
 */
final class ReminderNotifier {

    static final String ACTION_FIRE = "al.traininghub.app.reminder.FIRE";
    static final String ACTION_BUTTON = "al.traininghub.app.reminder.BUTTON";
    static final String ACTION_UNDO = "al.traininghub.app.reminder.UNDO";
    static final String ACTION_OPEN = "al.traininghub.app.reminder.OPEN";
    static final String EXTRA_ID = "id";
    static final String EXTRA_ACTION = "action";
    static final String EXTRA_TARGET = "target";
    static final String EXTRA_KEY = "vrull.key";
    /** Kur u ndërtua njoftimi (ose u prek shkurtorja, V193): dallon një prekje të re nga intent-i i vjetër që sistemi e jep sërish. */
    static final String EXTRA_STAMP = "vrull.stamp";
    /** Njoftimi "u regjistrua": nuk e heq plani i ri, që "Kthe mbrapsht" të mbetet deri në skadim. */
    static final String EXTRA_DONE = "vrull.done";

    /** Id-të e rikujtuesve (REMINDER_IDS te plan.ts) dhe të shtyrjeve. */
    static final int FIRST_ID = 5000;
    static final int LAST_ID = 5199;
    static final int FIRST_SNOOZE = 5200;
    static final int LAST_SNOOZE = 5299;
    /** Shtyrja kur JS-i nuk e jep (SNOOZE_MINUTES te plan.ts). */
    private static final double DEFAULT_SNOOZE_MINUTES = 30;
    /** Njoftimi "u regjistrua" ikën vetë pas 10 minutash. */
    private static final long DONE_TIMEOUT_MS = 10 * 60_000L;
    private static final long LOG_DAYS_MS = 14 * 24 * 3_600_000L;
    private static final int MAX_QUEUE = 200;
    private static final int MAX_LOG = 400;

    private static final String PREFS = "vrull_reminders";
    private static final String KEY_LIST = "list";
    private static final String KEY_SNOOZED = "snoozed";
    private static final String KEY_QUEUE = "queue";
    private static final String KEY_LOG = "log";
    private static final String KEY_CHANNEL = "channel";
    private static final String KEY_OPENED = "opened_stamps";
    private static final int MAX_OPENED = 50;
    /**
     * Rikujtuesi që tregon çdo njoftim i dukshëm, sipas id-së së njoftimit. Butonat lexojnë këtë, jo
     * listën: plani i ri u jep id-të rikujtuesve të tjerë, dhe një shtyrje që ra hiqet nga lista e saj.
     */
    private static final String KEY_SHOWN = "shown";
    private static final String KEY_SNOOZE_MINUTES = "snoozeMinutes";
    private static final String CHANNEL = "rikujtuesit";

    private static final Object LOCK = new Object();

    private ReminderNotifier() {}

    // ---- Planifikimi ----------------------------------------------------------------------

    /**
     * Lista e re zëvendëson të vjetrën: alarmet e saj hiqen, të rejat vendosen. Njoftimet e dukshme dhe
     * shtyrjet për `cancelKeys` (vakte, suplemente, ujë të regjistruar ndërkohë) hiqen.
     */
    static void schedule(Context context, JSONArray reminders, JSONObject channel, Set<String> cancelKeys, double snoozeMinutes) {
        // Data dhe ora vendore pranë çastit (V247): pas ndërrimit të zonës orare alarmi ndjek orën e vendit.
        for (int i = 0; i < reminders.length(); i++) {
            JSONObject item = reminders.optJSONObject(i);
            if (item != null) putQuietly(item, "local", localOf(item.optLong("at")));
        }
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray old = array(prefs.getString(KEY_LIST, null));
            for (int i = 0; i < old.length(); i++) {
                JSONObject item = old.optJSONObject(i);
                if (item != null) cancelAlarm(context, item.optInt("id"));
            }
            JSONObject snoozed = object(prefs.getString(KEY_SNOOZED, null));
            JSONObject keptSnoozed = new JSONObject();
            for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) {
                String id = it.next();
                JSONObject item = snoozed.optJSONObject(id);
                if (item == null) continue;
                if (cancelKeys.contains(item.optString("key"))) cancelAlarm(context, Integer.parseInt(id));
                else putQuietly(keptSnoozed, id, item);
            }
            prefs
                .edit()
                .putString(KEY_LIST, reminders.toString())
                .putString(KEY_SNOOZED, keptSnoozed.toString())
                .putString(KEY_CHANNEL, channel.toString())
                .putFloat(KEY_SNOOZE_MINUTES, (float) (snoozeMinutes > 0 ? snoozeMinutes : DEFAULT_SNOOZE_MINUTES))
                .commit();
            long now = System.currentTimeMillis();
            for (int i = 0; i < reminders.length(); i++) {
                JSONObject item = reminders.optJSONObject(i);
                if (item != null && item.optLong("at") > now) setAlarm(context, item.optInt("id"), item.optLong("at"));
            }
        }
        ensureChannel(context);
        if (!cancelKeys.isEmpty()) cancelShown(context, cancelKeys);
    }

    /**
     * Pas ndezjes së telefonit, përditësimit ose ndërrimit të zonës orare: alarmet e rikujtuesve që vijnë vendosen
     * sërish, secili në orën e tij vendore. Shtyrjet janë "pas 30 minutash" dhe mbeten te çasti i tyre.
     */
    static void restore(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            long now = System.currentTimeMillis();
            JSONArray list = retimed(context, prefs, now);
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.optJSONObject(i);
                if (item != null && item.optLong("at") > now) setAlarm(context, item.optInt("id"), item.optLong("at"));
            }
            JSONObject snoozed = object(prefs.getString(KEY_SNOOZED, null));
            for (java.util.Iterator<String> it = snoozed.keys(); it.hasNext(); ) {
                String id = it.next();
                JSONObject item = snoozed.optJSONObject(id);
                if (item != null) setAlarm(context, Integer.parseInt(id), Math.max(now + 5_000L, item.optLong("at")));
            }
        }
    }

    /** Fushat e orës vendore të një çasti: [viti, muaji, dita, ora, minuta, sekonda]. */
    private static JSONArray localOf(long at) {
        Calendar time = new GregorianCalendar();
        time.setTimeInMillis(at);
        JSONArray local = new JSONArray();
        for (int field : new int[] { Calendar.YEAR, Calendar.MONTH, Calendar.DAY_OF_MONTH, Calendar.HOUR_OF_DAY, Calendar.MINUTE, Calendar.SECOND }) {
            local.put(time.get(field));
        }
        return local;
    }

    /**
     * Lista me çastet e rillogaritura në zonën e tanishme orare. Preken vetëm ata që s'kanë rënë ende (çasti i
     * vjetër në të ardhmen): një rikujtues i rënë nuk bie dy herë kur udhëton drejt perëndimit.
     */
    private static JSONArray retimed(Context context, SharedPreferences prefs, long now) {
        JSONArray list = array(prefs.getString(KEY_LIST, null));
        boolean changed = false;
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            if (item == null) continue;
            JSONArray local = item.optJSONArray("local");
            long at = item.optLong("at");
            if (local == null || at <= now) continue;
            Calendar time = new GregorianCalendar();
            time.clear();
            time.set(local.optInt(0), local.optInt(1), local.optInt(2), local.optInt(3), local.optInt(4), local.optInt(5));
            long next = time.getTimeInMillis();
            // Milisekondat e çastit nuk janë te fushat.
            if (Math.abs(next - at) < 60_000L) continue;
            cancelAlarm(context, item.optInt("id"));
            putQuietly(item, "at", next);
            // Dita e ushqimit te kontrolli i ujit lëviz bashkë me orën.
            JSONObject check = item.optJSONObject("check");
            JSONObject water = check == null ? null : check.optJSONObject("water");
            if (water != null) {
                putQuietly(water, "from", water.optLong("from") + next - at);
                putQuietly(water, "until", water.optLong("until") + next - at);
            }
            changed = true;
        }
        if (changed) prefs.edit().putString(KEY_LIST, list.toString()).commit();
        return list;
    }

    // ---- Njoftimi -------------------------------------------------------------------------

    /** Alarmi i një rikujtuesi ose i një shtyrjeje: njoftimi me butonat. */
    static void fire(Context context, int id) {
        JSONObject item;
        synchronized (LOCK) {
            item = find(context, id);
            if (item == null) return;
            if (id >= FIRST_SNOOZE) {
                SharedPreferences prefs = prefs(context);
                JSONObject snoozed = object(prefs.getString(KEY_SNOOZED, null));
                snoozed.remove(String.valueOf(id));
                prefs.edit().putString(KEY_SNOOZED, snoozed.toString()).commit();
            }
        }
        item = answered(item, pending(context), HomeWidgetProvider.pending(context));
        if (item == null) return;
        ensureChannel(context);
        // Një njoftim që nuk tregohet nuk hyn te ditari: përndryshe do të numërohej si i injoruar (V247).
        if (!canShow(context)) return;
        synchronized (LOCK) {
            // Uji "kur jam prapa" vjen një herë në ditë (V37): kontrolli i dytë hesht kur i pari u tregua.
            if (once(item) && wasShown(context, item.optString("key"))) return;
            SharedPreferences prefs = prefs(context);
            JSONObject shown = object(prefs.getString(KEY_SHOWN, null));
            putQuietly(shown, String.valueOf(id), item);
            prefs.edit().putString(KEY_SHOWN, shown.toString()).commit();
            appendLog(context, item, false);
        }
        notify(context, id, reminderNotification(context, id, item));
    }

    /**
     * "Mbyll ditën" dhe uji me përgjigjet që presin te radhët (butonat e rikujtuesve, "+250 ml" i widget-it dhe i
     * pllakës), që JS-i s'i ka zbatuar ende (V247; `check` te reminders/plan.ts). Null kur s'mbetet asgjë; me
     * përgjigje por jo mjaft, teksti i dytë pa numra.
     */
    @Nullable
    private static JSONObject answered(JSONObject item, JSONArray queue, JSONArray taps) {
        JSONObject check = item.optJSONObject("check");
        if (check == null) return item;
        JSONObject data = item.optJSONObject("data");
        String date = data == null ? "" : data.optString("date");
        JSONArray meals = check.optJSONArray("meals");
        JSONObject water = check.optJSONObject("water");
        Set<String> left = new HashSet<>();
        for (int i = 0; meals != null && i < meals.length(); i++) left.add(meals.optString(i));
        JSONObject later = check.optJSONObject("later");
        JSONArray laterMeals = later == null ? null : later.optJSONArray("meals");
        Set<String> laterLeft = new HashSet<>();
        for (int i = 0; laterMeals != null && i < laterMeals.length(); i++) laterLeft.add(laterMeals.optString(i));
        boolean some = false;
        double added = 0;
        for (int i = 0; i < queue.length(); i++) {
            JSONObject entry = queue.optJSONObject(i);
            JSONObject values = entry == null ? null : entry.optJSONObject("data");
            if (values == null || !date.equals(values.optString("date"))) continue;
            String action = entry.optString("action");
            if ("ate".equals(action)) {
                some |= left.remove(values.optString("meal"));
                laterLeft.remove(values.optString("meal"));
            }
            JSONArray planned = "plan".equals(action) ? values.optJSONArray("meals") : null;
            for (int m = 0; planned != null && m < planned.length(); m++) {
                some |= left.remove(planned.optString(m));
                laterLeft.remove(planned.optString(m));
            }
            if ("drank".equals(action)) added += values.optInt("ml", 250);
        }
        if (meals != null && left.isEmpty()) {
            // Mbetet vetëm një vakt që s'ka ardhur ende (p.sh. para gjumit, V96b): teksti pa numër, pa buton.
            if (laterLeft.isEmpty()) return null;
            JSONObject next = copy(item);
            putQuietly(next, "title", later.optString("title"));
            putQuietly(next, "body", later.optString("body"));
            putQuietly(next, "actions", new JSONArray());
            return next;
        }
        if (water != null) {
            long from = water.optLong("from");
            long until = water.optLong("until");
            for (int i = 0; i < taps.length(); i++) {
                JSONObject tap = taps.optJSONObject(i);
                if (tap != null && tap.optLong("at") >= from && tap.optLong("at") < until) added += tap.optInt("ml");
            }
            if (added >= water.optDouble("enoughMl")) return null;
            some = added > 0;
        }
        JSONObject alt = some ? check.optJSONObject("alt") : null;
        if (alt == null) return item;
        JSONObject next = copy(item);
        putQuietly(next, "title", alt.optString("title"));
        putQuietly(next, "body", alt.optString("body"));
        if (alt.optJSONObject("done") != null) putQuietly(next, "done", alt.optJSONObject("done"));
        // "Krejt si në plan" pa asnjë vakt të planit të mbetur s'ka çfarë të regjistrojë.
        JSONArray planned = data == null ? null : data.optJSONArray("meals");
        if (meals != null && planned != null) {
            boolean open = false;
            for (int m = 0; m < planned.length(); m++) open |= left.contains(planned.optString(m));
            if (!open) putQuietly(next, "actions", new JSONArray());
        }
        return next;
    }

    private static boolean once(JSONObject item) {
        JSONObject check = item.optJSONObject("check");
        JSONObject water = check == null ? null : check.optJSONObject("water");
        return water != null && water.optBoolean("once");
    }

    /** A është te ditari një njoftim i treguar me këtë çelës (lloji dhe dita). */
    private static boolean wasShown(Context context, String key) {
        JSONArray log = array(prefs(context).getString(KEY_LOG, null));
        for (int i = 0; i < log.length(); i++) {
            JSONObject entry = log.optJSONObject(i);
            if (entry != null && key.equals(entry.optString("key"))) return true;
        }
        return false;
    }

    /** A do të dukej vërtet: njoftimet e app-it të lejuara dhe kanali i rikujtuesve i pandalur. */
    private static boolean canShow(Context context) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager == null ? null : manager.getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** Një buton: shtyrja vendos alarmin pas 30 minutash; çdo tjetër hyn te radha dhe njoftimi thotë "u regjistrua". */
    static void onButton(Context context, int id, String action) {
        JSONObject item;
        String uid = UUID.randomUUID().toString();
        synchronized (LOCK) {
            item = shownItem(context, id);
            if (item == null) {
                cancel(context, id);
                return;
            }
            markActed(context, item.optString("key"));
            if ("snooze".equals(action)) {
                SharedPreferences prefs = prefs(context);
                int snoozeId = FIRST_SNOOZE + Math.floorMod(id, LAST_SNOOZE - FIRST_SNOOZE + 1);
                long at = System.currentTimeMillis() + Math.round(prefs.getFloat(KEY_SNOOZE_MINUTES, (float) DEFAULT_SNOOZE_MINUTES) * 60_000.0);
                forgetShown(context, id);
                JSONObject snoozed = object(prefs.getString(KEY_SNOOZED, null));
                JSONObject copy = copy(item);
                putQuietly(copy, "id", snoozeId);
                putQuietly(copy, "at", at);
                putQuietly(snoozed, String.valueOf(snoozeId), copy);
                prefs.edit().putString(KEY_SNOOZED, snoozed.toString()).commit();
                setAlarm(context, snoozeId, at);
            } else {
                JSONObject entry = new JSONObject();
                putQuietly(entry, "id", uid);
                putQuietly(entry, "action", action);
                putQuietly(entry, "key", item.optString("key"));
                putQuietly(entry, "data", item.opt("data") == null ? JSONObject.NULL : item.opt("data"));
                putQuietly(entry, "at", System.currentTimeMillis());
                enqueue(context, entry);
            }
        }
        if ("drank".equals(action)) HomeWidgetProvider.renderAll(context);
        if ("snooze".equals(action)) {
            cancel(context, id);
        } else {
            notify(context, id, doneNotification(context, id, item, action, uid));
            RemindersPlugin.emitAction();
        }
    }

    /**
     * "Kthe mbrapsht": prekja hiqet nga radha dhe hyn një "undo". JS-i mund ta ketë lexuar prekjen pa e
     * hequr ende nga radha; "undo" e kthen atëherë, dhe s'bën asgjë për një prekje që nuk u zbatua.
     */
    static void onUndo(Context context, int id, String target) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray queue = array(prefs.getString(KEY_QUEUE, null));
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject entry = queue.optJSONObject(i);
                if (entry != null && !target.equals(entry.optString("id"))) kept.put(entry);
            }
            prefs.edit().putString(KEY_QUEUE, kept.toString()).commit();
            JSONObject undo = new JSONObject();
            putQuietly(undo, "id", UUID.randomUUID().toString());
            putQuietly(undo, "action", "undo");
            putQuietly(undo, "target", target);
            JSONObject item = shownItem(context, id);
            putQuietly(undo, "key", item == null ? "" : item.optString("key"));
            putQuietly(undo, "data", JSONObject.NULL);
            putQuietly(undo, "at", System.currentTimeMillis());
            enqueue(context, undo);
            forgetShown(context, id);
        }
        cancel(context, id);
        HomeWidgetProvider.renderAll(context);
        RemindersPlugin.emitAction();
    }

    private static Notification reminderNotification(Context context, int id, JSONObject item) {
        NotificationCompat.Builder builder = base(context, item)
            .setContentTitle(item.optString("title"))
            .setContentText(item.optString("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(item.optString("body")))
            .setWhen(item.optLong("at", System.currentTimeMillis()))
            .setShowWhen(true);
        JSONArray actions = item.optJSONArray("actions");
        for (int i = 0; actions != null && i < actions.length() && i < 3; i++) {
            JSONObject action = actions.optJSONObject(i);
            if (action == null) continue;
            builder.addAction(0, action.optString("title"), buttonIntent(context, id, action.optString("id"), i));
        }
        return builder.build();
    }

    private static Notification doneNotification(Context context, int id, JSONObject item, String action, String uid) {
        JSONObject done = item.optJSONObject("done");
        JSONObject texts = done == null ? null : done.optJSONObject(action);
        String title = texts == null ? item.optString("title") : texts.optString("title");
        String body = texts == null ? "" : texts.optString("body");
        NotificationCompat.Builder builder = base(context, item)
            .setContentTitle(title)
            .setContentText(body)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setTimeoutAfter(DONE_TIMEOUT_MS);
        Bundle extras = new Bundle();
        extras.putBoolean(EXTRA_DONE, true);
        builder.addExtras(extras);
        // Vetëm regjistrimet kthehen mbrapsht; "Po"/"Jo" ndryshohen te app-i.
        if ("ate".equals(action) || "took".equals(action) || "drank".equals(action) || "plan".equals(action)) {
            builder.addAction(0, item.optString("undo"), undoIntent(context, id, uid));
        }
        return builder.build();
    }

    private static NotificationCompat.Builder base(Context context, JSONObject item) {
        Bundle extras = new Bundle();
        extras.putString(EXTRA_KEY, item.optString("key"));
        return new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_pushimi)
            .setColor(ContextCompat.getColor(context, R.color.notification_ember))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .addExtras(extras)
            .setContentIntent(openIntent(context, item));
    }

    // ---- Radha dhe ditari, për JS-in --------------------------------------------------------

    static JSONArray pending(Context context) {
        synchronized (LOCK) {
            return array(prefs(context).getString(KEY_QUEUE, null));
        }
    }

    static void ack(Context context, Set<String> ids) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray queue = array(prefs.getString(KEY_QUEUE, null));
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject entry = queue.optJSONObject(i);
                if (entry != null && !ids.contains(entry.optString("id"))) kept.put(entry);
            }
            prefs.edit().putString(KEY_QUEUE, kept.toString()).commit();
        }
        // Gota e zbatuar është tani te totali i pamjes: widget-i s'e numëron dy herë.
        HomeWidgetProvider.renderAll(context);
    }

    static JSONArray log(Context context) {
        synchronized (LOCK) {
            return array(prefs(context).getString(KEY_LOG, null));
        }
    }

    /**
     * E merr prekjen një herë. Kur Android-i e vret procesin në sfond, aktiviteti rikthehet me intent-in e nisjes
     * së tij: pa këtë, dreka e djeshme do të hapej sërish (V176a). Mbahen vulat e fundit, jo vetëm një: nisja mund të jetë
     * nga njoftimi i drekës edhe kur më pas u prek uji. Pa vulë (njoftim i një versioni më të vjetër, widget-i) kalon.
     * E njëjta listë mban edhe vulat e shkurtoreve (HomeWidgetPlugin, V193): ato janë në ms, të njoftimeve në ms × 1000.
     */
    static boolean takeOpen(Context context, long stamp) {
        if (stamp <= 0) return true;
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray opened = array(prefs.getString(KEY_OPENED, null));
            JSONArray next = new JSONArray();
            boolean seen = false;
            for (int i = 0; i < opened.length(); i++) {
                if (opened.optLong(i) == stamp) seen = true;
                else if (i >= opened.length() - MAX_OPENED + 1) next.put(opened.optLong(i));
            }
            // Edhe një vulë e njohur kalon në fund: sa kohë detyra e saj rri te app-et e fundit, nuk del nga lista.
            prefs.edit().putString(KEY_OPENED, next.put(stamp).toString()).commit();
            return !seen;
        }
    }

    /** Hapja e app-it nga njoftimi: lloji nuk është injoruar. */
    static void markActed(Context context, String key) {
        if (key == null || key.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray log = array(prefs.getString(KEY_LOG, null));
            for (int i = 0; i < log.length(); i++) {
                JSONObject entry = log.optJSONObject(i);
                if (entry != null && key.equals(entry.optString("key"))) putQuietly(entry, "acted", true);
            }
            prefs.edit().putString(KEY_LOG, log.toString()).commit();
        }
    }

    private static void appendLog(Context context, JSONObject item, boolean acted) {
        SharedPreferences prefs = prefs(context);
        JSONArray log = array(prefs.getString(KEY_LOG, null));
        long cutoff = System.currentTimeMillis() - LOG_DAYS_MS;
        JSONArray kept = new JSONArray();
        for (int i = 0; i < log.length(); i++) {
            JSONObject entry = log.optJSONObject(i);
            if (entry == null || entry.optLong("shownAt") < cutoff) continue;
            // Një njoftim i shtyrë që vjen sërish mbetet "i prekur" (shtyrja është prekje).
            if (item.optString("key").equals(entry.optString("key"))) acted = acted || entry.optBoolean("acted");
            else kept.put(entry);
        }
        JSONObject data = item.optJSONObject("data");
        JSONObject entry = new JSONObject();
        putQuietly(entry, "key", item.optString("key"));
        putQuietly(entry, "kind", item.optString("kind"));
        putQuietly(entry, "date", data == null ? "" : data.optString("date"));
        putQuietly(entry, "shownAt", System.currentTimeMillis());
        putQuietly(entry, "acted", acted);
        kept.put(entry);
        while (kept.length() > MAX_LOG) kept.remove(0);
        prefs.edit().putString(KEY_LOG, kept.toString()).commit();
    }

    private static void enqueue(Context context, JSONObject entry) {
        SharedPreferences prefs = prefs(context);
        JSONArray queue = array(prefs.getString(KEY_QUEUE, null));
        queue.put(entry);
        while (queue.length() > MAX_QUEUE) queue.remove(0);
        prefs.edit().putString(KEY_QUEUE, queue.toString()).commit();
    }

    // ---- Ndihmës ----------------------------------------------------------------------------

    /** Rikujtuesi i njoftimit të dukshëm me këtë id; për njoftimet e vjetra pa të, ai i listës. */
    @Nullable
    private static JSONObject shownItem(Context context, int id) {
        JSONObject shown = object(prefs(context).getString(KEY_SHOWN, null)).optJSONObject(String.valueOf(id));
        return shown != null ? shown : find(context, id);
    }

    private static void forgetShown(Context context, int id) {
        SharedPreferences prefs = prefs(context);
        JSONObject shown = object(prefs.getString(KEY_SHOWN, null));
        if (shown.remove(String.valueOf(id)) != null) prefs.edit().putString(KEY_SHOWN, shown.toString()).commit();
    }

    @Nullable
    private static JSONObject find(Context context, int id) {
        SharedPreferences prefs = prefs(context);
        if (id >= FIRST_SNOOZE) return object(prefs.getString(KEY_SNOOZED, null)).optJSONObject(String.valueOf(id));
        JSONArray list = array(prefs.getString(KEY_LIST, null));
        for (int i = 0; i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            if (item != null && item.optInt("id") == id) return item;
        }
        return null;
    }

    private static void cancelShown(Context context, Set<String> keys) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        Set<Integer> ids = new HashSet<>();
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            Bundle extras = shown.getNotification().extras;
            String key = extras.getString(EXTRA_KEY);
            if (key != null && keys.contains(key) && !extras.getBoolean(EXTRA_DONE, false)) ids.add(shown.getId());
        }
        synchronized (LOCK) {
            for (int id : ids) forgetShown(context, id);
        }
        for (int id : ids) manager.cancel(id);
    }

    static void cancel(Context context, int id) {
        NotificationManagerCompat.from(context).cancel(id);
    }

    @SuppressLint("MissingPermission")
    private static void notify(Context context, int id, Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        try {
            NotificationManagerCompat.from(context).notify(id, notification);
        } catch (SecurityException ignored) {
            // Leja u hoq ndërkohë.
        }
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        JSONObject texts = object(prefs(context).getString(KEY_CHANNEL, null));
        // E njëjta id dhe rëndësi si kanali i v1 (lib/reminders-native.ts): Android-i përditëson vetëm emrin.
        NotificationChannel channel = new NotificationChannel(CHANNEL, texts.optString("name", "Vrull"), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(texts.optString("description"));
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private static PendingIntent fireIntent(Context context, int id) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION_FIRE).putExtra(EXTRA_ID, id);
        intent.setData(new Uri.Builder().scheme("vrull-reminder").authority("fire").appendPath(String.valueOf(id)).build());
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent buttonIntent(Context context, int id, String action, int index) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION_BUTTON).putExtra(EXTRA_ID, id).putExtra(EXTRA_ACTION, action);
        intent.setData(new Uri.Builder().scheme("vrull-reminder").authority("button").appendPath(String.valueOf(id)).appendPath(action).build());
        return PendingIntent.getBroadcast(context, id * 10 + index, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent undoIntent(Context context, int id, String uid) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION_UNDO).putExtra(EXTRA_ID, id).putExtra(EXTRA_TARGET, uid);
        intent.setData(new Uri.Builder().scheme("vrull-reminder").authority("undo").appendPath(String.valueOf(id)).appendPath(uid).build());
        return PendingIntent.getBroadcast(context, id * 10 + 9, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Prekja e njoftimit hap app-in; RemindersPlugin e shënon si të prekur. */
    private static PendingIntent openIntent(Context context, JSONObject item) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(ACTION_OPEN)
            .putExtra(EXTRA_KEY, item.optString("key"))
            // Id-ja e bën vulën të veçantë edhe kur dy njoftime dalin në të njëjtën milisekondë.
            .putExtra(EXTRA_STAMP, System.currentTimeMillis() * 1000 + Math.abs(item.optInt("id") % 1000))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.setData(new Uri.Builder().scheme("vrull-reminder").authority("open").appendPath(String.valueOf(item.optInt("id"))).build());
        return PendingIntent.getActivity(context, item.optInt("id"), intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Alarm i saktë kur lejohet, përndryshe sa më afër (si alarmi i pushimit te SessionNotifier). */
    @SuppressLint("MissingPermission")
    private static void setAlarm(Context context, int id, long at) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        PendingIntent intent = fireIntent(context, id);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarms.canScheduleExactAlarms()) {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
            } else {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
            }
        } catch (SecurityException e) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
        }
    }

    private static void cancelAlarm(Context context, int id) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(fireIntent(context, id));
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray array(@Nullable String text) {
        if (text == null) return new JSONArray();
        try {
            return new JSONArray(text);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static JSONObject object(@Nullable String text) {
        if (text == null) return new JSONObject();
        try {
            return new JSONObject(text);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static JSONObject copy(JSONObject source) {
        return object(source.toString());
    }

    private static void putQuietly(JSONObject target, String key, Object value) {
        try {
            target.put(key, value);
        } catch (JSONException ignored) {
            // Çelësi është gjithnjë tekst jo bosh.
        }
    }
}

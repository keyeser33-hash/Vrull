package al.traininghub.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import androidx.annotation.Nullable;
import java.util.HashMap;
import java.util.Map;

/**
 * Widget-i i vogël "Uji dhe proteina" (V255, SPEC §0.3ah), 2 × 1: uji i sotëm me synimin dhe "+250 ml" majtas, proteina
 * e ditës me synimin djathtas. Pamjen, radhën e gotave dhe çdo rivizatim i mban HomeWidgetProvider ({@code renderAll});
 * këtu është vetëm vizatimi. Gjysma e ujit shënon një gotë pa hapur app-in, gjysma e proteinës hap Ushqimin. Pa ujë te
 * pamja (pa hyrje, para hapave të parë, ose pas një dite pa app-in) del vetëm teksti që thotë çfarë duhet, si te
 * "Vrull sot", dhe prekja hap app-in.
 */
public class FuelWidgetProvider extends AppWidgetProvider {

    /** Nga kjo lartësi (dp) dy kolona me "+250 ml" poshtë; nën të (telefoni shtrirë, rrjeta të dendura) dy rreshta. */
    private static final int TALL_MIN_DP = 84;
    /** Nga kjo gjerësi (dp) butoni thotë "+250 ml", jo "+250". */
    private static final int WIDE_MIN_DP = 160;
    /** Gjerësia dhe lartësia më e vogël te res/xml/widget_fuel_info.xml. */
    private static final int MIN_WIDTH_DP = 110;
    private static final int MIN_HEIGHT_DP = 40;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        HomeWidgetProvider.renderAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id, HomeWidgetProvider.view(context));
    }

    static void render(Context context, AppWidgetManager manager, int id, HomeWidgetState.View view) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Launcher-i zgjedh pamjen më të madhe që hyn; çdo madhësi do një RemoteViews të vetin.
            Map<SizeF, RemoteViews> sizes = new HashMap<>();
            for (int width : new int[] { MIN_WIDTH_DP, WIDE_MIN_DP }) {
                for (int height : new int[] { MIN_HEIGHT_DP, TALL_MIN_DP }) {
                    sizes.put(new SizeF((float) width, (float) height), build(context, view, width, height));
                }
            }
            manager.updateAppWidget(id, new RemoteViews(sizes));
            return;
        }
        // Launcher-i jep dy madhësi: MIN_WIDTH × MAX_HEIGHT me telefonin drejt, MAX_WIDTH × MIN_HEIGHT shtrirë.
        Bundle options = manager.getAppWidgetOptions(id);
        RemoteViews portrait = build(
            context,
            view,
            size(options, AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, MIN_WIDTH_DP),
            size(options, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, TALL_MIN_DP)
        );
        RemoteViews landscape = build(
            context,
            view,
            size(options, AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, WIDE_MIN_DP),
            size(options, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, MIN_HEIGHT_DP)
        );
        manager.updateAppWidget(id, new RemoteViews(landscape, portrait));
    }

    /** Madhësia që jep launcher-i, ose `missing` kur nuk e jep. */
    private static int size(@Nullable Bundle options, String name, int missing) {
        int value = options == null ? 0 : options.getInt(name, 0);
        return value > 0 ? value : missing;
    }

    private static RemoteViews build(Context context, HomeWidgetState.View view, int width, int height) {
        boolean tall = height >= TALL_MIN_DP;
        RemoteViews views = new RemoteViews(context.getPackageName(), tall ? R.layout.widget_fuel_tall : R.layout.widget_fuel_short);
        views.setOnClickPendingIntent(android.R.id.background, HomeWidgetProvider.openIntent(context, HomeWidgetState.ACTION_OPEN));

        boolean ready = view.water != null;
        HomeWidgetProvider.line(views, R.id.widget_message, ready ? null : view.title);
        views.setViewVisibility(R.id.widget_water_area, ready ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_protein_area, ready && view.proteinText != null ? View.VISIBLE : View.GONE);
        if (!tall) views.setViewVisibility(R.id.widget_water_add, ready ? View.VISIBLE : View.GONE);
        if (!ready) return views;

        if (tall) {
            views.setTextViewText(R.id.widget_water_value, view.waterValue);
            HomeWidgetProvider.line(views, R.id.widget_water_goal, view.waterGoal);
            views.setTextViewText(R.id.widget_protein_value, text(view.proteinValue));
            HomeWidgetProvider.line(views, R.id.widget_protein_goal, view.proteinGoal);
            views.setTextViewText(R.id.widget_protein_label, text(view.proteinLabel));
        } else {
            views.setTextViewText(R.id.widget_water_value, joined(view.waterValue, view.waterGoal));
            views.setTextViewText(R.id.widget_protein_value, joined(view.proteinValue, view.proteinGoal));
        }
        views.setTextViewText(R.id.widget_water_add, width >= WIDE_MIN_DP ? view.waterLabel : view.waterShort);

        // Lexuesi i ekranit e thotë gjysmën të tërë: "Uji 1,5 nga 3,5 L. Shto 250 ml ujë", "Proteina 120 nga 180 g".
        views.setContentDescription(R.id.widget_water_area, view.water + ". " + view.waterSpoken);
        views.setContentDescription(R.id.widget_protein_area, text(view.proteinText));
        views.setOnClickPendingIntent(R.id.widget_water_area, HomeWidgetProvider.waterIntent(context));
        views.setOnClickPendingIntent(R.id.widget_protein_area, HomeWidgetProvider.openIntent(context, HomeWidgetState.ACTION_NUTRITION));
        // Te kolonat butoni është brenda gjysmës së ujit; te rreshtat rri veçmas, djathtas.
        if (!tall) views.setOnClickPendingIntent(R.id.widget_water_add, HomeWidgetProvider.waterIntent(context));
        return views;
    }

    private static String joined(@Nullable String value, @Nullable String goal) {
        return goal == null ? text(value) : text(value) + " " + goal;
    }

    private static String text(@Nullable String value) {
        return value == null ? "" : value;
    }
}

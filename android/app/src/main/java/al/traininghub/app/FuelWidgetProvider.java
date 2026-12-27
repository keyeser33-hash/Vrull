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
 * këtu është vetëm vizatimi. Te kolonat gjysma e ujit shënon një gotë pa hapur app-in, gjysma e proteinës hap Ushqimin.
 * Te pamja e ulët dy rreshtat janë tepër afër njëri-tjetrit për dy prekje të ndryshme (rreth 25 dp): ujin e shënon vetëm
 * butoni "+250", dhe pjesa majtas hap e gjitha Ushqimin. Pa ujë te pamja (pa hyrje, para hapave të parë, ose pas një
 * dite pa app-in) del vetëm teksti që thotë çfarë duhet, si te "Vrull sot", dhe prekja hap app-in.
 */
public class FuelWidgetProvider extends AppWidgetProvider {

    /** Nga kjo lartësi (dp) dy kolona me "+250 ml" poshtë; nën të (telefoni shtrirë, rrjeta të dendura) dy rreshta. */
    private static final int TALL_MIN_DP = 84;
    /** Nga këto gjerësi (dp) butoni thotë "+250 ml", jo "+250": te kolonat, dhe te rreshtat, ku ndan vendin me numrat. */
    private static final int WIDE_MIN_DP = 160;
    private static final int ROWS_WIDE_MIN_DP = 200;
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
            // Launcher-i zgjedh, nga ato që hyjnë, pamjen më të afërt me madhësinë: çdo gjerësi ka të dyja lartësitë, që një
            // widget i lartë të mos marrë rreshtat. Çdo madhësi do një RemoteViews të vetin.
            Map<SizeF, RemoteViews> sizes = new HashMap<>();
            for (int width : new int[] { MIN_WIDTH_DP, WIDE_MIN_DP, ROWS_WIDE_MIN_DP }) {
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

        HomeWidgetProvider.line(views, R.id.widget_message, view.water == null ? view.title : null);
        if (tall) columns(context, views, view);
        else rows(context, views, view);
        views.setTextViewText(R.id.widget_water_add, width >= (tall ? WIDE_MIN_DP : ROWS_WIDE_MIN_DP) ? view.waterLabel : view.waterShort);
        return views;
    }

    /** Dy kolona: çdo gjysmë preket e gjitha, dhe lexuesi i ekranit e thotë të tërë. */
    private static void columns(Context context, RemoteViews views, HomeWidgetState.View view) {
        boolean ready = view.water != null;
        show(views, R.id.widget_water_area, ready);
        show(views, R.id.widget_protein_area, ready && view.proteinText != null);
        if (!ready) return;
        views.setTextViewText(R.id.widget_water_value, view.waterValue);
        HomeWidgetProvider.line(views, R.id.widget_water_goal, view.waterGoal);
        views.setTextViewText(R.id.widget_protein_value, text(view.proteinValue));
        HomeWidgetProvider.line(views, R.id.widget_protein_goal, view.proteinGoal);
        views.setTextViewText(R.id.widget_protein_label, text(view.proteinLabel));
        // "Uji 1,5 nga 3,5 L. Shto 250 ml ujë" dhe "Proteina 120 nga 180 g".
        views.setContentDescription(R.id.widget_water_area, view.water + ". " + view.waterSpoken);
        views.setContentDescription(R.id.widget_protein_area, text(view.proteinText));
        views.setOnClickPendingIntent(R.id.widget_water_area, HomeWidgetProvider.waterIntent(context));
        views.setOnClickPendingIntent(R.id.widget_protein_area, HomeWidgetProvider.openIntent(context, HomeWidgetState.ACTION_NUTRITION));
    }

    /** Dy rreshta dhe butoni djathtas, vetëm dy zona prekjeje. */
    private static void rows(Context context, RemoteViews views, HomeWidgetState.View view) {
        boolean ready = view.water != null;
        show(views, R.id.widget_food_area, ready);
        show(views, R.id.widget_water_add, ready);
        if (!ready) return;
        views.setTextViewText(R.id.widget_water_value, joined(view.waterValue, view.waterGoal));
        show(views, R.id.widget_protein_row, view.proteinText != null);
        views.setTextViewText(R.id.widget_protein_value, joined(view.proteinValue, view.proteinGoal));
        // "Uji 1,5 nga 3,5 L. Proteina 120 nga 180 g", pastaj butoni "Shto 250 ml ujë".
        views.setContentDescription(R.id.widget_food_area, joined(view.water + ".", view.proteinText));
        views.setContentDescription(R.id.widget_water_add, view.waterSpoken);
        views.setOnClickPendingIntent(R.id.widget_food_area, HomeWidgetProvider.openIntent(context, HomeWidgetState.ACTION_NUTRITION));
        views.setOnClickPendingIntent(R.id.widget_water_add, HomeWidgetProvider.waterIntent(context));
    }

    private static void show(RemoteViews views, int id, boolean visible) {
        views.setViewVisibility(id, visible ? View.VISIBLE : View.GONE);
    }

    private static String joined(@Nullable String value, @Nullable String goal) {
        return goal == null ? text(value) : text(value) + " " + goal;
    }

    private static String text(@Nullable String value) {
        return value == null ? "" : value;
    }
}

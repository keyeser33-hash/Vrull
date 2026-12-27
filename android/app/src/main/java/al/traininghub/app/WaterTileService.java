package al.traininghub.app;

import android.content.Context;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Pllaka "+250 ml" te paneli i shpejtë i Android-it (V247). Një prekje hyn te e njëjta radhë uji me butonin e
 * widget-it (HomeWidgetProvider), që JS-i e zbaton një herë; punon edhe me ekran të kyçur, pa hapur app-in.
 * Nëntitulli (Android 10+) është uji i ditës, nga pamja e widget-it. Teksti në gjuhën e app-it.
 */
public class WaterTileService extends TileService {

    @Override
    public void onStartListening() {
        show();
    }

    @Override
    public void onClick() {
        if (HomeWidgetProvider.tileTotal(this) == null) return;
        HomeWidgetProvider.addWater(this);
        show();
    }

    private void show() {
        Tile tile = getQsTile();
        if (tile == null) return;
        String total = HomeWidgetProvider.tileTotal(this);
        Context texts = AppReplacedReceiver.inLanguage(this, AppUpdaterPlugin.language(this));
        tile.setLabel(texts.getString(R.string.tile_water_label));
        // Një veprim, jo një çelës: kurrë "ndezur".
        tile.setState(total == null ? Tile.STATE_UNAVAILABLE : Tile.STATE_INACTIVE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.setSubtitle(total == null || total.isEmpty() ? null : total);
        tile.updateTile();
    }
}

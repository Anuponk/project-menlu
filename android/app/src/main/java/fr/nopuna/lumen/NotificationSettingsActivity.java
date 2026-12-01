package fr.nopuna.lumen;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

/**
 * #1034: « Autoriser les notifications » in the web game opens this activity
 * (intent://notifications#Intent;scheme=lumen-app;package=…;end). It shows the
 * system screen for Lumen's notifications, where a single switch allows them, then
 * relaunches the game on its notifications panel with Android's own switch (on/off).
 * The browser keeps its own copy of the permission until its process restarts; the
 * page asks again on return, and since 1.0.9 the app answers that request from
 * Android's real setting (see NotificationDelegation). It never changes a setting
 * itself and carries no data from the page.
 */
public final class NotificationSettingsActivity extends Activity {
    private static final int SETTINGS_REQUEST = 1034;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) return;
        if (!open(appNotificationSettings()) && !open(appDetailsSettings())) returnToGame();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SETTINGS_REQUEST) returnToGame();
    }

    private Intent appNotificationSettings() {
        if (Build.VERSION.SDK_INT < 26) return null;
        return new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
    }

    private Intent appDetailsSettings() {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getPackageName(), null));
    }

    private boolean open(Intent intent) {
        if (intent == null) return false;
        try {
            startActivityForResult(intent, SETTINGS_REQUEST);
            return true;
        } catch (ActivityNotFoundException | SecurityException error) {
            return false;
        }
    }

    private void returnToGame() {
        Intent game = new Intent(this, LauncherActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("https://" + host() + "/#"
                        + PushSettingsReturn.returnFragment(NotificationManagerCompat.from(this).areNotificationsEnabled())))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        try {
            startActivity(game);
        } catch (ActivityNotFoundException error) {
            // Nothing else to do: the player reopens Lumen from its icon.
        }
        finish();
    }

    private String host() {
        try {
            ActivityInfo info = getPackageManager().getActivityInfo(getComponentName(), PackageManager.GET_META_DATA);
            String value = info.metaData == null ? null : info.metaData.getString("fr.nopuna.lumen.HOST");
            if (value != null && !value.isEmpty()) return value;
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        return "lumen.nopuna.fr";
    }
}

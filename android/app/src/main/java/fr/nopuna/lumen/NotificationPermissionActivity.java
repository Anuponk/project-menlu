package fr.nopuna.lumen;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.text.TextUtils;

import androidx.core.app.ActivityCompat;

import com.google.androidbrowserhelper.trusted.NotificationUtils;

/**
 * #1034: shows Android's notification permission dialog when the web game asks for
 * notifications (an explicit tap in Mon espace), then reports the result to the
 * browser. Same flow as Android Browser Helper's NotificationPermissionRequestActivity,
 * except that a refusal is reported as « ask », never « blocked » (see
 * {@link NotificationDelegation}). Android itself decides whether the dialog can still
 * appear; nothing here re-asks or loops.
 */
public final class NotificationPermissionActivity extends Activity {
    private String channelName;
    private Messenger messenger;

    /** The intent the browser starts; mutable because the browser adds its messenger. */
    static PendingIntent pendingIntent(Context context, String channelName) {
        Intent intent = new Intent(context.getApplicationContext(), NotificationPermissionActivity.class)
                .putExtra(NotificationDelegation.CHANNEL_NAME, channelName);
        int flags = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        return PendingIntent.getActivity(context.getApplicationContext(), 0, intent, flags);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        channelName = getIntent().getStringExtra(NotificationDelegation.CHANNEL_NAME);
        messenger = getIntent().getParcelableExtra(NotificationDelegation.MESSENGER);
        if (TextUtils.isEmpty(channelName) || messenger == null) {
            finish();
            return;
        }
        if (state != null) return; // The pending dialog survives a configuration change.
        if (Build.VERSION.SDK_INT >= 33) {
            ActivityCompat.requestPermissions(this, new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        } else {
            report();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        report();
    }

    /** Android's real setting after the dialog (or without it before Android 13). */
    private void report() {
        boolean enabled = NotificationUtils.areNotificationsEnabled(this, channelName);
        if (Build.VERSION.SDK_INT >= 33) {
            enabled = enabled && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        Bundle data = new Bundle();
        data.putInt(NotificationDelegation.PERMISSION_STATUS, NotificationDelegation.status(enabled));
        Message message = Message.obtain();
        message.setData(data);
        try {
            messenger.send(message);
        } catch (RemoteException ignored) {
            // The browser went away; its next request asks again.
        }
        finish();
    }
}

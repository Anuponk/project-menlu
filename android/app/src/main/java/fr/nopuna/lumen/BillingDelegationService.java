package fr.nopuna.lumen;

import android.os.Bundle;
import android.text.TextUtils;

import androidx.browser.trusted.TrustedWebActivityCallbackRemote;

import com.google.androidbrowserhelper.playbilling.digitalgoods.DigitalGoodsRequestHandler;
import com.google.androidbrowserhelper.trusted.DelegationService;
import com.google.androidbrowserhelper.trusted.NotificationUtils;

/**
 * #729: exposes the Digital Goods API to the web app so that purchases inside the
 * Play-distributed TWA use Google Play Billing. Purchases are verified server-side.
 *
 * <p>#1034: also answers the browser's two notification permission commands itself,
 * so that the browser never stores a « blocked » that outlives Android's own switch
 * (see {@link NotificationDelegation}). Every other command goes to the helper.
 */
public class BillingDelegationService extends DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new DigitalGoodsRequestHandler(getApplicationContext()));
    }

    @Override
    public Bundle onExtraCommand(String commandName, Bundle args, TrustedWebActivityCallbackRemote callback) {
        if (!NotificationDelegation.handles(commandName)) return super.onExtraCommand(commandName, args, callback);
        Bundle result = new Bundle();
        String channelName = args == null ? null : args.getString(NotificationDelegation.CHANNEL_NAME);
        if (TextUtils.isEmpty(channelName)) {
            result.putBoolean(NotificationDelegation.SUCCESS, false);
            return result;
        }
        if (NotificationDelegation.CHECK_COMMAND.equals(commandName)) {
            boolean enabled = NotificationUtils.areNotificationsEnabled(this, channelName);
            result.putInt(NotificationDelegation.PERMISSION_STATUS, NotificationDelegation.status(enabled));
        } else {
            result.putParcelable(NotificationDelegation.PENDING_INTENT,
                    NotificationPermissionActivity.pendingIntent(this, channelName));
        }
        result.putBoolean(NotificationDelegation.SUCCESS, true);
        return result;
    }
}

package fr.nopuna.lumen;

/**
 * #1034: what the app tells the browser about Lumen's notification permission.
 *
 * <p>The browser stores the answer for the site and re-reads it only when its own
 * process restarts. A stored « blocked » therefore outlived the player re-enabling
 * notifications in Android's settings: the page got « denied » at once, without the
 * browser asking the app again. The app now never answers « blocked »: it answers
 * « allowed » or « ask ». With « ask » stored, every explicit request from the page
 * reaches the app again, which then reads Android's real setting.
 *
 * <p>Names and values follow the Trusted Web Activity contract of Android Browser
 * Helper ({@code NotificationDelegationExtraCommandHandler}, {@code PermissionStatus}).
 */
final class NotificationDelegation {
    static final String CHECK_COMMAND = "checkNotificationPermission";
    static final String REQUEST_COMMAND = "getNotificationPermissionRequestPendingIntent";
    static final String CHANNEL_NAME = "notificationChannelName";
    static final String MESSENGER = "messenger";
    static final String PERMISSION_STATUS = "permissionStatus";
    static final String PENDING_INTENT = "notificationPermissionRequestPendingIntent";
    static final String SUCCESS = "success";

    static final int ALLOW = 0;
    static final int BLOCK = 1;
    static final int ASK = 2;

    private NotificationDelegation() {}

    /** Never {@link #BLOCK}: a stored block would outlive Android's own switch. */
    static int status(boolean enabled) {
        return enabled ? ALLOW : ASK;
    }

    /** The two notification commands are answered by Lumen; any other goes to the helper. */
    static boolean handles(String commandName) {
        return CHECK_COMMAND.equals(commandName) || REQUEST_COMMAND.equals(commandName);
    }
}

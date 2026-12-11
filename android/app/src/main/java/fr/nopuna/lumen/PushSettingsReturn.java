package fr.nopuna.lumen;

/**
 * #1034: the launch fragment that brings the player back from Android's
 * notification settings to the game's notifications panel. Since 1.0.9 it also says
 * whether Android now allows Lumen's notifications, so the page can tell « still
 * off in Android » from « on in Android, but the browser has not re-read it yet ».
 * The launcher still adds its language and native version (#1021, #848) after it,
 * in the same fragment.
 */
final class PushSettingsReturn {
    static final String FRAGMENT = "lumen-push=settings";
    static final String ANDROID_STATE = "lumen-android-notifications=";

    private PushSettingsReturn() {}

    /** The return marker with Android's own notification switch. */
    static String returnFragment(boolean androidAllows) {
        return FRAGMENT + "&" + ANDROID_STATE + (androidAllows ? "on" : "off");
    }

    /** True for the exact return fragments only; any other fragment is left as is. */
    static boolean isReturn(String fragment) {
        return FRAGMENT.equals(fragment)
                || returnFragment(true).equals(fragment)
                || returnFragment(false).equals(fragment);
    }

    /** The launch fragment: the return marker (if any), then the launcher's own parts. */
    static String launchFragment(String existing, String launcherParts) {
        return isReturn(existing) ? existing + "&" + launcherParts : launcherParts;
    }
}

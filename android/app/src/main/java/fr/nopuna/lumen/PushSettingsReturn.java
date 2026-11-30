package fr.nopuna.lumen;

/**
 * #1034: the launch fragment that brings the player back from Android's
 * notification settings to the game's notifications panel. The launcher still adds
 * its language and native version (#1021, #848) after it, in the same fragment.
 */
final class PushSettingsReturn {
    static final String FRAGMENT = "lumen-push=settings";

    private PushSettingsReturn() {}

    /** True for the exact return fragment only; any other fragment is left as is. */
    static boolean isReturn(String fragment) {
        return FRAGMENT.equals(fragment);
    }

    /** The launch fragment: the return marker (if any), then the launcher's own parts. */
    static String launchFragment(String existing, String launcherParts) {
        return isReturn(existing) ? FRAGMENT + "&" + launcherParts : launcherParts;
    }
}

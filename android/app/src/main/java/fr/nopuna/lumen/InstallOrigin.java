package fr.nopuna.lumen;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;

/**
 * #1507: the reference Google Play keeps from the link that led to the installation
 * ({@code utm_source=…&lumen_to=…}), handed once to the web game as a launch-URL
 * fragment. A fragment never reaches a server; the web side validates it against its
 * closed lists. Nothing else is read: no advertising identifier, no click time.
 */
final class InstallOrigin {
    /** Launches that may wait for Google Play's answer before Lumen stops asking. */
    static final int MAX_TRIES = 3;
    private static final int MAX_LENGTH = 500;

    private InstallOrigin() {}

    /** Only a fresh installation has an origin to report, never an update of the app. */
    static boolean expected(long firstInstall, long lastUpdate, boolean done, int tries) {
        return !done && tries < MAX_TRIES && firstInstall > 0 && firstInstall == lastUpdate;
    }

    /** The fragment part, or null when Google Play has nothing usable. */
    static String fragment(String referrer) {
        if (referrer == null || referrer.isEmpty() || referrer.length() > MAX_LENGTH) return null;
        try {
            return "lumen-referrer=" + URLEncoder.encode(referrer, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException error) {
            return null;
        }
    }
}

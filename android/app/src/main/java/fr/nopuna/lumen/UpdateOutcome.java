package fr.nopuna.lumen;

/**
 * #1510: what the update check of this cold start came to, in one word, handed to the web
 * game with the native version ({@code #lumen-update=postponed.14}). Until now a lost or
 * silenced offer left no trace outside Logcat. Nothing personal: a word from a closed list
 * and, when Google Play offered one, its version code.
 */
final class UpdateOutcome {
    private UpdateOutcome() {}

    /**
     * @param event the last event the launcher logged, or null when no check ran
     * @param play the Play status of the check ({@code timeout}, {@code error_-3},
     *        {@code availability_2_install_0}, {@code unsafe_or_offline}…)
     */
    static String of(String event, String play, int installed, int offered) {
        if (event == null) return null;
        switch (event) {
            case "postponed": return "postponed";
            case "flexible_accepted": return "accepted";
            case "flexible_declined": return "declined";
            case "store_opened": return "store";
            case "flexible_failed":
            case "flow_unavailable":
            case "complete_failed":
            case "store_unavailable":
            case "immediate_failed": return "failed";
            case "RECOMMEND":
            case "READY":
            case "STORE_ADVISORY": return "silenced"; // already postponed or declined
            case "REQUIRE":
            case "RESUME_IMMEDIATE":
            case "immediate_started":
            case "immediate_accepted":
            case "immediate_cancelled": return "required";
            default: break;
        }
        if ("unsafe_or_offline".equals(play)) return "skipped";
        if ("timeout".equals(play)) return "timeout";
        if (play == null || play.startsWith("error") || "unchecked".equals(play)) return "error";
        return offered > installed ? "pending" : "current";
    }

    /** The fragment part, or null when no check ran. */
    static String fragment(String event, String play, int installed, int offered) {
        String outcome = of(event, play, installed, offered);
        if (outcome == null) return null;
        boolean code = offered > installed && offered <= UpdatePolicy.MAX_VERSION_CODE;
        return "lumen-update=" + outcome + (code ? "." + offered : "");
    }
}

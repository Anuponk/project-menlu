package fr.nopuna.lumen;

import org.junit.Test;

import static org.junit.Assert.*;

public final class UpdateOutcomeTest {
    private static final String OFFER = "availability_2_install_0";
    private static final String NONE = "availability_1_install_0";

    @Test
    public void noCheckSaysNothing() {
        assertNull(UpdateOutcome.fragment(null, "unchecked", 12, 0));
    }

    @Test
    public void aCheckWithoutOfferTellsWhy() {
        assertEquals("lumen-update=current", UpdateOutcome.fragment("CONTINUE", NONE, 13, 0));
        assertEquals("lumen-update=timeout", UpdateOutcome.fragment("CONTINUE", "timeout", 12, 0));
        assertEquals("lumen-update=error", UpdateOutcome.fragment("CONTINUE", "error_-3", 12, 0));
        assertEquals("lumen-update=error", UpdateOutcome.fragment("CONTINUE", "error", 12, 0));
        assertEquals("lumen-update=skipped", UpdateOutcome.fragment("continue", "unsafe_or_offline", 12, 0));
    }

    @Test
    public void anOfferTellsWhatThePlayerDid() {
        assertEquals("lumen-update=postponed.13", UpdateOutcome.fragment("postponed", OFFER, 12, 13));
        assertEquals("lumen-update=accepted.13", UpdateOutcome.fragment("flexible_accepted", OFFER, 12, 13));
        assertEquals("lumen-update=declined.13", UpdateOutcome.fragment("flexible_declined", OFFER, 12, 13));
        assertEquals("lumen-update=store.13", UpdateOutcome.fragment("store_opened", OFFER, 12, 13));
        assertEquals("lumen-update=failed.13", UpdateOutcome.fragment("flow_unavailable", OFFER, 12, 13));
        assertEquals("lumen-update=failed.13", UpdateOutcome.fragment("flexible_failed", OFFER, 12, 13));
    }

    @Test
    public void anOfferAlreadyAnsweredIsSilencedAndADownloadIsPending() {
        assertEquals("lumen-update=silenced.13", UpdateOutcome.fragment("RECOMMEND", OFFER, 12, 13));
        assertEquals("lumen-update=silenced.13", UpdateOutcome.fragment("READY", "availability_2_install_11", 12, 13));
        assertEquals("lumen-update=pending.13", UpdateOutcome.fragment("CONTINUE", "availability_2_install_2", 12, 13));
        assertEquals("lumen-update=required.13", UpdateOutcome.fragment("immediate_cancelled", OFFER, 12, 13));
    }

    @Test
    public void onlyAClosedWordAndACodeLeaveTheLauncher() {
        String[] events = {"CONTINUE", "continue", "postponed", "RECOMMEND", "anything else", "flexible_accepted"};
        String[] plays = {OFFER, NONE, "timeout", "error_x y&z=1#", null, "unsafe_or_offline"};
        for (String event : events) for (String play : plays) for (int offered : new int[] {0, 13, Integer.MAX_VALUE}) {
            assertTrue(UpdateOutcome.fragment(event, play, 12, offered)
                    .matches("lumen-update=[a-z]{5,9}(\\.[0-9]{1,10})?"));
        }
        assertEquals("lumen-update=postponed", UpdateOutcome.fragment("postponed", OFFER, 12, Integer.MAX_VALUE));
    }
}

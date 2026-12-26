package fr.nopuna.lumen;

import org.junit.Test;

import static org.junit.Assert.*;

public final class InstallOriginTest {
    @Test
    public void theReferenceBecomesOneFragmentPart() {
        assertEquals("lumen-referrer=utm_source%3Dfacebook%26utm_campaign%3Dnoel%26lumen_to%3Ddaily",
                InstallOrigin.fragment("utm_source=facebook&utm_campaign=noel&lumen_to=daily"));
        assertEquals("lumen-referrer=a%20b%23c", InstallOrigin.fragment("a b#c"));
    }

    @Test
    public void nothingIsInvented() {
        assertNull(InstallOrigin.fragment(null));
        assertNull(InstallOrigin.fragment(""));
        assertNull(InstallOrigin.fragment(new String(new char[501]).replace('\0', 'a')));
    }

    @Test
    public void onlyAFreshInstallationIsAsked() {
        assertTrue(InstallOrigin.expected(10, 10, false, 0));
        assertFalse("an update has no new origin", InstallOrigin.expected(10, 20, false, 0));
        assertFalse("once", InstallOrigin.expected(10, 10, true, 0));
        assertFalse("bounded", InstallOrigin.expected(10, 10, false, InstallOrigin.MAX_TRIES));
        assertFalse(InstallOrigin.expected(0, 0, false, 0));
    }
}

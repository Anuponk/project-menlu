package fr.nopuna.lumen;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PushSettingsReturnTest {
    @Test
    public void onlyTheExactMarkerIsAReturn() {
        assertTrue(PushSettingsReturn.isReturn("lumen-push=settings"));
        assertFalse(PushSettingsReturn.isReturn(null));
        assertFalse(PushSettingsReturn.isReturn(""));
        assertFalse(PushSettingsReturn.isReturn("access_token=abc"));
        assertFalse(PushSettingsReturn.isReturn("lumen-push=settings&x=1"));
    }

    @Test
    public void theReturnKeepsTheLauncherLanguageAndVersion() {
        assertEquals("lumen-push=settings&lumen-app-language=fr&lumen-native=1.0.8+9",
                PushSettingsReturn.launchFragment("lumen-push=settings", "lumen-app-language=fr&lumen-native=1.0.8+9"));
        assertEquals("lumen-app-language=auto",
                PushSettingsReturn.launchFragment(null, "lumen-app-language=auto"));
    }
}

package fr.nopuna.lumen;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PushSettingsReturnTest {
    @Test
    public void onlyTheExactMarkersAreAReturn() {
        assertTrue(PushSettingsReturn.isReturn("lumen-push=settings"));
        assertTrue(PushSettingsReturn.isReturn("lumen-push=settings&lumen-android-notifications=on"));
        assertTrue(PushSettingsReturn.isReturn("lumen-push=settings&lumen-android-notifications=off"));
        assertFalse(PushSettingsReturn.isReturn(null));
        assertFalse(PushSettingsReturn.isReturn(""));
        assertFalse(PushSettingsReturn.isReturn("access_token=abc"));
        assertFalse(PushSettingsReturn.isReturn("lumen-push=settings&x=1"));
        assertFalse(PushSettingsReturn.isReturn("lumen-push=settings&lumen-android-notifications=maybe"));
    }

    @Test
    public void theReturnCarriesAndroidsOwnSwitch() {
        assertEquals("lumen-push=settings&lumen-android-notifications=on", PushSettingsReturn.returnFragment(true));
        assertEquals("lumen-push=settings&lumen-android-notifications=off", PushSettingsReturn.returnFragment(false));
    }

    @Test
    public void theReturnKeepsTheLauncherLanguageAndVersion() {
        assertEquals("lumen-push=settings&lumen-app-language=fr&lumen-native=1.0.8+9",
                PushSettingsReturn.launchFragment("lumen-push=settings", "lumen-app-language=fr&lumen-native=1.0.8+9"));
        assertEquals("lumen-push=settings&lumen-android-notifications=on&lumen-app-language=fr&lumen-native=1.0.9+11",
                PushSettingsReturn.launchFragment("lumen-push=settings&lumen-android-notifications=on",
                        "lumen-app-language=fr&lumen-native=1.0.9+11"));
        assertEquals("lumen-app-language=auto",
                PushSettingsReturn.launchFragment(null, "lumen-app-language=auto"));
    }
}

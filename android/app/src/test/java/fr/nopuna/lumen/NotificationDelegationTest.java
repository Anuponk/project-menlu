package fr.nopuna.lumen;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class NotificationDelegationTest {
    @Test
    public void theAppNeverReportsAStoredBlock() {
        assertEquals(NotificationDelegation.ALLOW, NotificationDelegation.status(true));
        assertEquals(NotificationDelegation.ASK, NotificationDelegation.status(false));
        assertNotEquals(NotificationDelegation.BLOCK, NotificationDelegation.status(false));
    }

    @Test
    public void onlyTheTwoNotificationCommandsAreAnsweredByLumen() {
        assertTrue(NotificationDelegation.handles("checkNotificationPermission"));
        assertTrue(NotificationDelegation.handles("getNotificationPermissionRequestPendingIntent"));
        assertFalse(NotificationDelegation.handles("getDetails"));
        assertFalse(NotificationDelegation.handles(null));
    }

    @Test
    public void theValuesFollowTheBrowserHelperContract() {
        assertEquals(0, NotificationDelegation.ALLOW);
        assertEquals(1, NotificationDelegation.BLOCK);
        assertEquals(2, NotificationDelegation.ASK);
        assertEquals("permissionStatus", NotificationDelegation.PERMISSION_STATUS);
        assertEquals("notificationPermissionRequestPendingIntent", NotificationDelegation.PENDING_INTENT);
        assertEquals("notificationChannelName", NotificationDelegation.CHANNEL_NAME);
        assertEquals("messenger", NotificationDelegation.MESSENGER);
    }
}

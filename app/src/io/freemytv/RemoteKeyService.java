package io.freemytv;

import android.accessibilityservice.AccessibilityService;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Sees the remote's keys before any app does, so the app buttons work from inside Netflix, Disney and the rest. The
 * system waits for it on every key (up to half a second), so it runs in a process of its own and does next to nothing.
 */
public class RemoteKeyService extends AccessibilityService {
    /** Lima: this process is always up, so it also waits for the room's alarm. */
    @Override protected void onServiceConnected() {
        AlarmaRazer.start(this);
    }

    @Override protected boolean onKeyEvent(KeyEvent event) {
        AlarmaRazer.lastKey = event.getEventTime();
        return RemoteKeys.onKey(this, event);
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent event) {}

    @Override public void onInterrupt() {}
}

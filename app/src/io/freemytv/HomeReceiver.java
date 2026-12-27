package io.freemytv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;

/**
 * System notices for the main process: the TV booted, this app was updated, the sleep timer or the room's alarm
 * (Despertar) went off, or the installer answered about an update (Updates). Not exported.
 */
public class HomeReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            HomeMode.bootCheck(context);
            Updates.schedule(context);
            Despertar.schedule(context);
        } else if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            HomeMode.verify(context);   // app updated: complete Free My TV mode if something is missing
            HomeMode.ensureRemoteService(context, 3_000);
            Updates.schedule(context);
            Despertar.schedule(context);
            later(() -> Updates.cleanUp(context));
        } else if (Updates.ACTION.equals(action)) {
            later(() -> Updates.status(context, intent));
        } else if (Despertar.ACTION.equals(action)) {
            later(() -> Despertar.fire(context));   // ADB is network
        } else if (Despertar.WARM.equals(action)) {
            new Thread(() -> Despertar.warm(context)).start();   // longer than a notice may be held: its own wake lock
            later(() -> SystemClock.sleep(8_000));
        } else if (SleepTimer.ACTION.equals(action)) {
            long setAt = intent.getLongExtra("setAt", 0);
            later(() -> SleepTimer.fire(context, setAt));   // ADB is network
        }
    }

    /** Off the main thread (Updates may wait for a check under way), with the notice held open until it's done. */
    private void later(Runnable work) {
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                work.run();
            } finally {
                result.finish();
            }
        }).start();
    }
}

package io.freemytv;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import java.io.IOException;
import java.util.Calendar;

/**
 * Lima, the room: Aurora wakes ToroHuar. Every day at aurora_alarm (HH:mm, config.properties; empty = no alarm) the
 * TV comes on by itself and opens Aurora calling him (web/aurora.js, «Aurora te despierta»). The alarm is the
 * system's alarm clock, so it fires with the TV asleep; the next one is set as each one fires, at boot and when the
 * app is updated or opened. Only in a home_style=aurora build.
 */
final class Despertar {
    static final String ACTION = HomeMode.PKG + ".DESPERTAR";

    /** When the alarm opened Aurora (ms), in the intent that opens it: see {@link #calls}. */
    private static final String AT = "despertarA";

    private Despertar() {}

    /**
     * Whether this intent is the alarm going off now. Android keeps the intent that opened Aurora and hands it over
     * again when it brings her back after closing her to free memory: hours later that isn't the alarm (2026-12-22,
     * Home called him at 17:20).
     */
    static boolean calls(Intent i) {
        return Math.abs(System.currentTimeMillis() - i.getLongExtra(AT, 0)) < 120_000;
    }

    /** Minutes after midnight of aurora_alarm, or -1 without one. */
    static int minutes() {
        if (!Config.AURORA) return -1;
        String[] p = Config.AURORA_ALARM.trim().split(":");
        if (p.length != 2) return -1;
        try {
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static PendingIntent alarm(Context c) {
        Intent i = new Intent(ACTION).setClass(c, HomeReceiver.class);
        return PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Sets the next alarm (a new one replaces the old): today if its time is still ahead, else tomorrow. */
    static void schedule(Context c) {
        int at = minutes();
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        if (at < 0) {
            am.cancel(alarm(c));
            return;
        }
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, at / 60);
        next.set(Calendar.MINUTE, at % 60);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis() + 30_000) next.add(Calendar.DAY_OF_MONTH, 1);
        Intent show = new Intent(c, AuroraActivity.class);
        PendingIntent open = PendingIntent.getActivity(c, 8, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(next.getTimeInMillis(), open), alarm(c));
    }

    /**
     * The alarm went off (off the main thread): the screen on, Aurora in front calling him, and the next alarm.
     * Through the TV's own ADB, like the rest of Free My TV: a shell can turn the screen on and start an activity from
     * the background on every Android version; the wake lock is the fallback for the screen.
     */
    static void fire(Context c) {
        schedule(c);
        PowerManager pm = c.getSystemService(PowerManager.class);
        PowerManager.WakeLock lock = null;
        if (pm != null) {
            //noinspection deprecation: the only way an app turns the screen on without an activity in front
            lock = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP
                    | PowerManager.ON_AFTER_RELEASE, "freemytv:despertar");
            lock.acquire(15_000);
        }
        long now = System.currentTimeMillis();
        String open = "am start -n " + c.getPackageName() + "/io.freemytv.AuroraActivity --el " + AT + " " + now;
        try (Adb adb = Adb.connect(c, 10_000, null)) {
            adb.shell("input keyevent KEYCODE_WAKEUP");
            adb.shell(open);
            AppLog.w("despertar: TV on, Aurora calling");
        } catch (IOException e) {
            AppLog.w("despertar: no ADB (" + e.getMessage() + "), opening Aurora from the app");
            try {
                c.startActivity(new Intent(c, AuroraActivity.class).putExtra(AT, now)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (RuntimeException e2) {
                AppLog.w("despertar: " + e2);
            }
        }
    }
}

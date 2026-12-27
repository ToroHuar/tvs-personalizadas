package io.freemytv;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

import java.io.IOException;

/**
 * Lima, the room: Aurora wakes ToroHuar. At the hour he asked for (AlarmaRazer; none asked, none rings) the TV comes on
 * by itself and opens Aurora calling him (web/aurora.js, «Aurora te despierta»). The alarm is the system's alarm clock, so it fires with the TV asleep; the next one is set as each one fires, at boot and when the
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

    private static PendingIntent alarm(Context c) {
        Intent i = new Intent(ACTION).setClass(c, HomeReceiver.class);
        return PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Today's hour (HH:mm), or "" if it doesn't ring today. */
    static String today(Context c) {
        return Config.AURORA ? AlarmaHora.of(AlarmaRazer.rule(c), AlarmaHora.day(java.util.Calendar.getInstance())) : "";
    }

    /** Whether today's alarm rang less than `within` ms ago. */
    static boolean rang(Context c, long now, long within) {
        long at = AlarmaHora.next(now - within - 30_000, AlarmaRazer.rule(c));
        return at > 0 && at <= now;
    }

    /** Sets the next alarm; there is only ever one, a new one replaces the old. */
    static void schedule(Context c) {
        long at = Config.AURORA ? AlarmaHora.next(System.currentTimeMillis(), AlarmaRazer.rule(c)) : -1;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        if (at < 0) {
            am.cancel(alarm(c));
            return;
        }
        Intent show = new Intent(c, AuroraActivity.class);
        PendingIntent open = PendingIntent.getActivity(c, 8, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open), alarm(c));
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

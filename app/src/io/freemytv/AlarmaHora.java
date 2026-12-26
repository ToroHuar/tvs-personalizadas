package io.freemytv;

import java.util.Calendar;
import java.util.Locale;

/**
 * When the room's alarm rings next (Despertar): every day at aurora_alarm, except on the date of aurora_alarm_una
 * («yyyy-MM-dd HH:mm»), when it rings only at that hour. Past that date, or if it can't be read, it changes nothing.
 */
final class AlarmaHora {
    private AlarmaHora() {}

    /** Minutes after midnight of HH:mm, or -1. */
    static int minutes(String hhmm) {
        String[] p = hhmm.trim().split(":");
        if (p.length != 2) return -1;
        try {
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    /** The next alarm after now (ms), or -1 without a daily one. */
    static long next(long now, String daily, String once) {
        int every = minutes(daily);
        if (every < 0) return -1;
        String[] una = once.trim().split("\\s+");
        int only = una.length == 2 ? minutes(una[1]) : -1;
        for (int d = 0; ; d++) {
            Calendar c = Calendar.getInstance();
            c.setTimeInMillis(now);
            c.add(Calendar.DAY_OF_MONTH, d);
            String day = String.format(Locale.US, "%04d-%02d-%02d",
                    c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
            int at = only >= 0 && day.equals(una[0]) ? only : every;
            c.set(Calendar.HOUR_OF_DAY, at / 60);
            c.set(Calendar.MINUTE, at % 60);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            if (c.getTimeInMillis() > now + 30_000) return c.getTimeInMillis();
        }
    }
}

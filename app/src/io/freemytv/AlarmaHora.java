package io.freemytv;

import java.util.Calendar;
import java.util.Locale;

/**
 * When the room's alarm rings next (Despertar), from the rule the Razer gives (AlarmaRazer): «12 siempre=sin
 * 2026-12-28=05:30»: its version, the hour of every day and the hour of some dates; «sin» is no alarm.
 */
final class AlarmaHora {
    private AlarmaHora() {}

    private static final String HOUR = "(sin|([01]\\d|2[0-3]):[0-5]\\d)";

    static boolean valid(String rule) {
        return rule.matches("\\d{1,9} siempre=" + HOUR + "( 20\\d\\d-\\d\\d-\\d\\d=" + HOUR + ")*");
    }

    /** 0 without a rule. */
    static int version(String rule) {
        return valid(rule) ? Integer.parseInt(rule.substring(0, rule.indexOf(' '))) : 0;
    }

    /** The hour (HH:mm) of a day (yyyy-MM-dd), or "" if it doesn't ring. */
    static String of(String rule, String day) {
        if (!valid(rule)) return "";
        String every = "sin";
        for (String s : rule.split(" ")) {
            if (s.startsWith(day + "=")) return hour(s);
            if (s.startsWith("siempre=")) every = s;
        }
        return hour(every);
    }

    private static String hour(String s) {
        String h = s.substring(s.indexOf('=') + 1);
        return h.equals("sin") ? "" : h;
    }

    static String day(Calendar c) {
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** The next alarm after now (ms), within a year, or -1 if there is none. */
    static long next(long now, String rule) {
        for (int d = 0; d <= 366; d++) {
            Calendar c = Calendar.getInstance();
            c.setTimeInMillis(now);
            c.add(Calendar.DAY_OF_MONTH, d);
            String at = of(rule, day(c));
            if (at.isEmpty()) continue;
            c.set(Calendar.HOUR_OF_DAY, Integer.parseInt(at.substring(0, 2)));
            c.set(Calendar.MINUTE, Integer.parseInt(at.substring(3)));
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            if (c.getTimeInMillis() > now + 30_000) return c.getTimeInMillis();
        }
        return -1;
    }
}

package io.freemytv;

import java.text.SimpleDateFormat;

public final class AlarmaHoraTest {
    private static final SimpleDateFormat F = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
    private static int assertions;

    private static void rings(String now, String daily, String once, String expected) throws Exception {
        assertions++;
        long next = AlarmaHora.next(F.parse(now).getTime(), daily, once);
        String got = next < 0 ? "none" : F.format(next);
        if (!got.equals(expected)) throw new AssertionError(now + " [" + once + "]: " + got + ", expected " + expected);
    }

    public static void main(String[] args) throws Exception {
        String una = "2026-12-26 08:00";
        rings("2026-12-25 22:00:00", "09:00", una, "2026-12-26 08:00:00");
        rings("2026-12-26 03:00:00", "09:00", una, "2026-12-26 08:00:00");
        rings("2026-12-26 08:00:00", "09:00", una, "2026-12-27 09:00:00");   // as it fires: never 9:00 the same day
        rings("2026-12-26 08:30:00", "09:00", una, "2026-12-27 09:00:00");
        rings("2026-12-27 09:00:01", "09:00", una, "2026-12-28 09:00:00");
        rings("2026-12-25 08:00:00", "09:00", una, "2026-12-25 09:00:00");
        rings("2026-12-26 08:30:00", "09:00", "2026-12-26 10:15", "2026-12-26 10:15:00");   // later than the daily one
        rings("2026-12-25 22:00:00", "09:00", "", "2026-12-26 09:00:00");
        rings("2026-12-25 22:00:00", "09:00", "2026-12-26 25:00", "2026-12-26 09:00:00");   // unreadable: the daily one
        rings("2026-12-25 22:00:00", "", una, "none");
        System.out.println("AlarmaHora: " + assertions + " ok");
    }
}

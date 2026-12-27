package io.freemytv;

import java.text.SimpleDateFormat;

public final class AlarmaHoraTest {
    private static final SimpleDateFormat F = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
    private static int assertions;

    private static void rings(String now, String rule, String expected) throws Exception {
        assertions++;
        long next = AlarmaHora.next(F.parse(now).getTime(), rule);
        String got = next < 0 ? "none" : F.format(next);
        if (!got.equals(expected)) throw new AssertionError(now + " [" + rule + "]: " + got + ", expected " + expected);
    }

    private static void is(Object got, Object expected) {
        assertions++;
        if (!got.equals(expected)) throw new AssertionError(got + ", expected " + expected);
    }

    public static void main(String[] args) throws Exception {
        String una = "12 siempre=sin 2026-12-28=05:30";
        rings("2026-12-27 21:00:00", una, "2026-12-28 05:30:00");
        rings("2026-12-28 05:30:00", una, "none");   // as it rings, and never at 9:00 that day
        rings("2026-12-27 21:00:00", "11 siempre=sin", "none");
        rings("2026-12-27 21:00:00", "", "none");   // before the first rule
        rings("2026-12-27 21:00:00", "13 siempre=09:00", "2026-12-28 09:00:00");
        rings("2026-12-27 21:00:00", "14 siempre=09:00 2026-12-28=sin", "2026-12-29 09:00:00");
        rings("2026-12-27 21:00:00", "15 siempre=09:00 2026-12-28=10:15 2026-12-29=08:00", "2026-12-28 10:15:00");
        rings("2026-12-28 10:15:00", "15 siempre=09:00 2026-12-28=10:15 2026-12-29=08:00", "2026-12-29 08:00:00");
        rings("2026-12-27 21:00:00", "16 siempre=25:00", "none");   // unreadable: nothing rings
        is(AlarmaHora.version(una), 12);
        is(AlarmaHora.version("<html>"), 0);
        is(AlarmaHora.of(una, "2026-12-28"), "05:30");
        is(AlarmaHora.of(una, "2026-12-29"), "");
        System.out.println("AlarmaHora: " + assertions + " ok");
    }
}

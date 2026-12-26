package io.freemytv;

public final class VolumenMinimoTest {
    private static void step(int pct, int max, int expected) {
        int got = VolumenMinimo.step(pct, max);
        if (got != expected) throw new AssertionError(pct + "% of " + max + ": " + got + ", expected " + expected);
    }

    public static void main(String[] args) {
        step(20, 15, 3);
        step(21, 15, 4);
        step(1, 15, 1);   // never 0 for a minimum
        step(100, 15, 15);
        step(150, 15, 15);
        step(35, 100, 35);
        step(20, 0, 0);
        // What the page reads back (AuroraVoz.volume, rounded) is never under what was asked.
        for (int max : new int[]{7, 15, 25, 30, 100}) for (int pct = 1; pct <= 100; pct++) {
            if (Math.round(VolumenMinimo.step(pct, max) * 100f / max) < pct) throw new AssertionError(pct + "% of " + max);
        }
        System.out.println("VolumenMinimo: ok");
    }
}

package io.freemytv;

/** Lima: the step of the TV's volume (0 to max) from which pct % is heard. Rounded up: never under the minimum. */
final class VolumenMinimo {
    private VolumenMinimo() {}

    static int step(int pct, int max) {
        int p = Math.max(0, Math.min(100, pct));
        return (p * max + 99) / 100;
    }
}

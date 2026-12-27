package io.freemytv;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.SystemClock;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lima, the room: the alarm's hour, changed with a sentence and no new build. The Razer (the home server) has the rule;
 * this waits on it all the time from the process that is always up (:keys), so a change arrives at once. It keeps the
 * rule in a file, sets the alarm, reads it back from Android and only then tells the Razer it is set. With the TV
 * asleep the Razer turns it on by the network: Aurora doesn't greet for that, and the TV goes back to sleep.
 */
final class AlarmaRazer extends Thread {
    private static final int WAIT_S = 25;
    /** How long after waking up a key or an alarm still means somebody is there. */
    private static final long NEAR_MS = 180_000;
    private static final Pattern WAKE = Pattern.compile("mLastWakeTime=(\\d+)");

    private final Context c;
    private volatile HttpURLConnection open;
    /** The TV just came on: the next answer comes without waiting (the greeting is held for it). */
    private volatile boolean now;
    /** The last key of the remote (uptimeMillis), in :keys. */
    static volatile long lastKey;

    private AlarmaRazer(Context c) {
        super("alarma-razer");
        this.c = c.getApplicationContext();
    }

    private static boolean started;

    static synchronized void start(Context c) {
        if (started || !Config.AURORA || Config.AURORA_FEED.isEmpty()) return;
        started = true;
        AlarmaRazer a = new AlarmaRazer(c);
        a.start();
        a.c.registerReceiver(new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent i) {
                a.again();
            }
        }, new IntentFilter(Intent.ACTION_SCREEN_ON));
    }

    /** The TV just came on: what was waiting since before it slept is dead, ask anew. */
    private void again() {
        now = true;
        new Thread(() -> {
            HttpURLConnection h = open;
            if (h != null) h.disconnect();
            interrupt();
        }).start();
    }

    // MARK: - What is kept

    private static File file(Context c, String name) {
        return new File(c.getFilesDir(), name);
    }

    private static String read(Context c, String name) {
        try {
            return new String(Files.readAllBytes(file(c, name).toPath()), StandardCharsets.UTF_8).trim();
        } catch (IOException e) {
            return "";
        }
    }

    private static void write(Context c, String name, String text) throws IOException {
        File part = file(c, name + ".part");
        Files.write(part.toPath(), text.getBytes(StandardCharsets.UTF_8));
        Files.move(part.toPath(), file(c, name).toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    /** The rule in force, "" before the first one: no alarm. */
    static String rule(Context c) {
        return read(c, "alarma.txt");
    }

    /**
     * Whether the Razer turned the TV on for the alarm in this waking: 1 yes, 0 no, -1 it hasn't answered yet. For the
     * greeting, in another process: «<elapsedRealtime of the answer> <1 or 0>».
     */
    static int wokenByAlarm(Context c, long sinceElapsed) {
        String[] s = read(c, "alarma-visto.txt").split(" ");
        try {
            return s.length == 2 && Long.parseLong(s[0]) >= sinceElapsed && Long.parseLong(s[0]) <= SystemClock.elapsedRealtime()
                    ? Integer.parseInt(s[1]) : -1;
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    // MARK: - The wait

    @Override public void run() {
        int told = -1;
        while (true) {
            try {
                String key = Secrets.get(c, Secrets.AURORA_KEY);
                if (key.isEmpty()) {
                    pause(60_000);
                    continue;
                }
                String mine = rule(c);
                int have = AlarmaHora.version(mine);
                String got = ask("GET", "?v=" + have + "&espera=" + (told == have && !now ? WAIT_S : 0), key);
                now = false;
                boolean woken = got.endsWith(" despierta");
                if (woken) got = got.substring(0, got.lastIndexOf(' '));
                if (!AlarmaHora.valid(got)) {   // the Razer has no rule yet: what the TV has stays
                    pause(15_000);
                    continue;
                }
                write(c, "alarma-visto.txt", SystemClock.elapsedRealtime() + (woken ? " 1" : " 0"));
                if (!got.equals(mine)) write(c, "alarma.txt", got);
                int version = AlarmaHora.version(got);
                if (version == told && !woken) continue;
                long at = set(got);
                ask("POST", "?v=" + version + "&proxima=" + at, key);
                told = version;
                AppLog.w("alarma: version " + version + " set, next " + at);
                if (woken) sleepAgain(at);
            } catch (IOException | RuntimeException e) {
                AppLog.w("alarma: " + e.getClass().getSimpleName() + " " + e.getMessage());
                pause(5_000);
            }
        }
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            // the TV came on: ask now
        }
    }

    /** Sets the alarm and reads it back: when it rings (ms), or -1. Throws if Android has another one. */
    private long set(String rule) throws IOException {
        Despertar.schedule(c);
        long want = AlarmaHora.next(System.currentTimeMillis(), rule);
        AlarmManager.AlarmClockInfo info = c.getSystemService(AlarmManager.class).getNextAlarmClock();
        boolean ours = info != null && info.getShowIntent() != null
                && c.getPackageName().equals(info.getShowIntent().getCreatorPackage());
        long has = ours ? info.getTriggerTime() : -1;
        if (has != want) throw new IOException("Android has " + has + ", wanted " + want);
        return want;
    }

    /** The Razer turned the TV on only for this: off again, unless somebody is using it or the alarm is about to ring. */
    private void sleepAgain(long next) {
        long now = System.currentTimeMillis();
        if (next > 0 && next - now < NEAR_MS || Despertar.rang(c, now, NEAR_MS)) return;
        try (Adb adb = Adb.connect(c, 10_000, null)) {
            Matcher m = WAKE.matcher(adb.shell("dumpsys power"));
            if (!m.find() || lastKey >= Long.parseLong(m.group(1)) || !byNetwork(adb)) return;
            adb.shell("input keyevent KEYCODE_SLEEP");
            AppLog.w("alarma: set, TV off again");
        } catch (IOException e) {
            AppLog.w("alarma: couldn't turn the TV off (" + e.getMessage() + ")");
        }
    }

    /** Whether the last thing that turned the TV on was the network (the remote's button gives WAKE_REASON_POWER_BUTTON). */
    static boolean byNetwork(Adb adb) throws IOException {
        String log = adb.shell("logcat -d -b all -s PowerManagerService:* | grep 'Waking up from' | tail -n 1");
        return log.contains("MtkNetworkMonitorService");
    }

    private String ask(String method, String query, String key) throws IOException {
        URL feed = new URL(Config.AURORA_FEED);
        HttpURLConnection h = (HttpURLConnection) new URL(feed, "/tv/alarma.txt" + query).openConnection();
        open = h;
        try {
            h.setConnectTimeout(5_000);
            h.setReadTimeout((WAIT_S + 10) * 1000);
            h.setUseCaches(false);
            h.setRequestMethod(method);
            h.setRequestProperty("Authorization", "Bearer " + key);
            if (method.equals("POST")) {
                h.setDoOutput(true);
                h.setFixedLengthStreamingMode(0);
                h.getOutputStream().close();
            }
            int code = h.getResponseCode();
            if (code != 200) throw new IOException("answer " + code);
            try (InputStream in = h.getInputStream()) {
                byte[] b = new byte[4096];
                int n = 0, r;
                while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
                return new String(b, 0, n, StandardCharsets.UTF_8).trim();
            }
        } finally {
            open = null;
            h.disconnect();
        }
    }
}

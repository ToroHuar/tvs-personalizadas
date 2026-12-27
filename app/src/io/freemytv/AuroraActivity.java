package io.freemytv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Lima: ToroHuar's Aurora home on an Android TV, the same web page the LG runs (web/aurora.js), in a WebView.
 * The page talks to the TV through FmtvAndroid (web/tv.js): the apps it can open, opening one or an HDMI input, the
 * inputs, and leaving with Back. Built only with home_style=aurora (build.sh puts the page in assets/aurora/ and turns
 * this activity on); the usual Free My TV stays as it is.
 */
public class AuroraActivity extends Activity {

    private WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    /** package + its update time -> the icon as a data: URL, so coming back doesn't redraw every icon. */
    private static final Map<String, String> ICONS = new HashMap<>();
    /** The room's alarm opened it (Despertar): the page asks once, FmtvAndroid.despertar(). */
    private volatile boolean despertar;
    private AuroraVoz voz;
    /** The TV was turned on and Aurora hasn't greeted yet: she does as soon as she is in front, once. */
    private boolean greet;
    /** The screen went off and its coming on hasn't been heard. */
    private boolean off;
    private boolean resumed;
    /**
     * The TV turned off and on. Android keeps Aurora alive through standby, so the page doesn't start again and can't
     * tell by itself. Behind another app the process is frozen and only the last of the two arrives, on waking up:
     * "on" without its "off" counts too; after an "off" already greeted for in onResume, it doesn't.
     */
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) {
                off = greet = true;
                getPreferences(MODE_PRIVATE).edit().remove(GREETED).apply();
                web.evaluateJavascript("window.AuroraApaga&&AuroraApaga()", null);
            } else {
                if (!off) greet = true;
                off = false;
                greet();
            }
        }
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        despertar = Despertar.calls(getIntent());
        if (Build.VERSION.SDK_INT >= 27) {   // the alarm brings it over a sleeping screen
            setTurnScreenOn(true);
            setShowWhenLocked(true);
        }
        voz = new AuroraVoz(this, this::spoke);
        Despertar.schedule(this);
        web = page(this);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.setDefaultFocusHighlightEnabled(false);   // Android's 1 px orange frame around the focused view
        web.addJavascriptInterface(new Bridge(this), "FmtvAndroid");
        setContentView(web);
        web.requestFocus();
        // Closed to free memory and opened again without the TV having been off: the finished home, no welcome.
        SharedPreferences p = getPreferences(MODE_PRIVATE);
        boolean back = p.getInt(BOOT, -1) == boot() && Math.abs(asleep() - p.getLong(GREETED, -10_000)) < 1000;
        AppLog.w("aurora: starts, " + (back ? "back" : "greeting"));
        web.loadUrl(back ? PAGE + "?vuelve=1" : PAGE);
        greeted();
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screen, f);   // only the system sends these
    }

    /** At the last welcome: which boot it was, and asleep(). */
    private static final String BOOT = "arranque", GREETED = "saludo";

    private int boot() {
        return Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, 0);
    }

    /** How long the TV has slept since it booted (ms). It sleeps only turned off: unchanged = not turned off since. */
    private static long asleep() {
        return SystemClock.elapsedRealtime() - SystemClock.uptimeMillis();
    }

    private void greeted() {
        getPreferences(MODE_PRIVATE).edit().putInt(BOOT, boot()).putLong(GREETED, asleep()).apply();
    }

    /** Greets for the TV coming on, if it is owed and Aurora is in front with the screen on. */
    private void greet() {
        if (!greet || !resumed || !getSystemService(PowerManager.class).isInteractive()) return;
        greet = false;
        greeted();
        long on = SystemClock.elapsedRealtime();
        work.execute(() -> {
            if (forAlarm(on)) return;
            main.post(() -> {
                if (isDestroyed() || !resumed) return;
                AppLog.w("aurora: TV on, greeting");
                web.evaluateJavascript("window.AuroraSaluda&&AuroraSaluda()", null);
            });
        });
    }

    /**
     * Whether the Razer turned the TV on only to leave the alarm's hour (AlarmaRazer): then she says nothing, the TV
     * goes off again by itself. With the remote it is known at once; by the network, when the Razer answers.
     */
    private boolean forAlarm(long on) {
        if (Config.AURORA_FEED.isEmpty()) return false;
        try (Adb adb = Adb.connect(this, 0, null)) {
            if (!AlarmaRazer.byNetwork(adb)) return false;
        } catch (IOException e) {
            return false;
        }
        for (int i = 0; i < 40; i++) {
            int woken = AlarmaRazer.wokenByAlarm(this, on - 3_000);
            if (woken >= 0) return woken == 1;
            SystemClock.sleep(250);
        }
        return false;
    }

    static final String PAGE = "file:///android_asset/aurora/index.html";

    /** A WebView ready for Aurora's page, here and in the screensaver (AuroraDream). */
    static WebView page(Context c) {
        WebView web = new WebView(c);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);   // the last feed and the row, for the next start
        s.setMediaPlaybackRequiresUserGesture(false);   // Aurora's voice greets without a key first
        s.setAllowFileAccess(true);
        // The page is a file: it reads the Razer's feed (CORS *, http on the home network: network_security_config).
        s.setAllowFileAccessFromFileURLs(true);
        s.setTextZoom(100);   // the TV's font size setting would break a layout drawn to the pixel
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        web.setWebViewClient(new Stay());
        web.setWebChromeClient(new Console());
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        return web;
    }

    /** The alarm while Aurora is already open: the page starts calling him now. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (Despertar.calls(intent)) {
            despertar = true;
            web.evaluateJavascript("window.AuroraDespierta&&AuroraDespierta()", null);
        }
    }

    /** A sentence of the TV's voice ended (ok false: not said). */
    private void spoke(final int id, final boolean ok) {
        main.post(() -> {
            if (!isDestroyed()) web.evaluateJavascript("window.AuroraVoz&&AuroraVoz.listo(" + id + "," + ok + ")", null);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.resumeTimers();
        web.requestFocus();
        resumed = true;
        greet();
    }

    @Override
    protected void onPause() {
        resumed = false;
        // The page hears visibilitychange and goes quiet; timers stop so it costs nothing behind another app.
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onStop() {
        web.pauseTimers();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(screen);
        work.shutdownNow();
        voz.close();
        web.destroy();
        super.onDestroy();
    }

    /** Back never reaches a WebView's page: it goes to the page as the LG's Back key (461), and the page decides. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                web.evaluateJavascript("(function(){var e=document.createEvent('Event');e.initEvent('keydown',true,true);"
                        + "Object.defineProperty(e,'keyCode',{value:461});document.dispatchEvent(e);})()", null);
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private void prepare(String sentences) {
        try {
            JSONArray a = new JSONArray(sentences);
            List<String> all = new java.util.ArrayList<>();
            for (int i = 0; i < a.length(); i++) all.add(a.getString(i));
            voz.prepare(all);
        } catch (org.json.JSONException e) {
            AppLog.w("aurora voz: " + e);
        }
    }

    /** A reply to the page's request number id (TV._reply in web/tv.js). */
    private void reply(final int id, final String json) {
        main.post(() -> {
            if (!isDestroyed()) web.evaluateJavascript("TV._reply(" + id + "," + json + ")", null);
        });
    }

    private String icon(PackageManager pm, String pkg) {
        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            long updated = pm.getPackageInfo(pkg, 0).lastUpdateTime;
            String key = pkg + "@" + updated;
            synchronized (ICONS) {
                if (ICONS.containsKey(key)) return ICONS.get(key);
            }
            Drawable d = ai.loadIcon(pm);
            int size = 96;
            Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, size, size);
            d.draw(new Canvas(b));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
            b.recycle();
            String url = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            synchronized (ICONS) {
                ICONS.put(key, url);
            }
            return url;
        } catch (Exception e) {
            return "";
        }
    }

    /** Nothing leaves the page. */
    static final class Stay extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return !url.startsWith("file:///android_asset/");
        }
    }

    /** The page's console in the app's log (adb logcat -s FreeMyTV). */
    static final class Console extends WebChromeClient {
        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            AppLog.w("aurora " + m.messageLevel() + " " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }
    }

    /** The TV apps it can open, as the LG lists them: [{id, title, icon, color}]. */
    private void sendApps(final int id) {
        work.execute(() -> {
            JSONArray out = new JSONArray();
            try {
                PackageManager pm = getPackageManager();
                for (String[] a : HomeApps.launchable(this)) {
                    if (a[0].equals(getPackageName())) continue;
                    out.put(new JSONObject().put("id", a[0]).put("title", a[1]).put("icon", icon(pm, a[0])).put("color", ""));
                }
            } catch (Exception e) {
                AppLog.w("aurora apps: " + e);
            }
            reply(id, out.toString());
        });
    }

    /** The HDMI inputs, as the LG gives them: [{id, key, label, symbol, connected}]. */
    private void sendInputs(final int id) {
        work.execute(() -> {
            JSONArray out = new JSONArray();
            try {
                for (HomeApps.Item it : HomeApps.inputs(this, true)) {
                    out.put(new JSONObject().put("id", "input:" + it.inputId).put("key", it.key)
                            .put("label", it.label).put("symbol", "hdmi").put("connected", it.connected));
                }
            } catch (Exception e) {
                AppLog.w("aurora inputs: " + e);
            }
            reply(id, out.toString());
        });
    }

    /** Opens an app (its package) or an input ("input:<TV input id>"); whether it could. */
    private boolean open(String id) {
        try {
            Intent intent;
            if (id.startsWith("input:")) {
                String inputId = id.substring(6);
                HomeApps.Item found = null;
                for (HomeApps.Item it : HomeApps.inputs(this, true)) {
                    if (inputId.equals(it.inputId)) found = it;
                }
                if (found == null) return false;
                intent = HomeApps.inputIntent(this, found);
            } else {
                intent = HomeApps.launchIntent(getPackageManager(), id);
                if (intent == null) return false;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            AppLog.w("aurora launch " + id + ": " + e);
            return false;
        }
    }

    /** Back on the first screen: Aurora steps aside to whatever was before, alive for coming back. */
    private void leave() {
        main.post(() -> moveTaskToBack(true));
    }

    /** What the page reaches as FmtvAndroid (web/tv.js). Slow answers come back later through TV._reply.
     *  (Static, without lambdas: this d8 crashes on lambdas and anonymous classes inside an inner class.) */
    static final class Bridge {
        private final AuroraActivity a;

        Bridge(AuroraActivity a) {
            this.a = a;
        }

        @JavascriptInterface
        public void apps(int id) {
            a.sendApps(id);
        }

        @JavascriptInterface
        public void inputs(int id) {
            a.sendInputs(id);
        }

        @JavascriptInterface
        public boolean launch(String id) {
            return a.open(id);
        }

        @JavascriptInterface
        public void back() {
            a.leave();
        }

        /** Lima: his room's key for the Razer's feed (tools/send_key.py ... aurora_feed_key), "" if it wasn't sent. */
        @JavascriptInterface
        public String llaveAurora() {
            return Secrets.get(a, Secrets.AURORA_KEY);
        }

        /** Whether the alarm opened Aurora: true once, then false. */
        @JavascriptInterface
        public boolean despertar() {
            boolean d = a.despertar;
            a.despertar = false;
            return d;
        }

        /** The hour the alarm has today (HH:mm), or "". */
        @JavascriptInterface
        public String alarmaHoy() {
            return Despertar.today(a);
        }

        /** Gets the TV's voice ready to say these sentences (a JSON list) with no wait. */
        @JavascriptInterface
        public void prepara(String sentences) {
            a.prepare(sentences);
        }

        /** The TV's voice says text; AuroraVoz.listo(id, ok) when it ends. */
        @JavascriptInterface
        public void habla(String text, int id) {
            a.voz.say(text, id);
        }

        @JavascriptInterface
        public void calla() {
            a.voz.quiet();
        }

        /** The TV's volume, 0-100 (-1 unknown). */
        @JavascriptInterface
        public int volumen() {
            return a.voz.volume();
        }

        @JavascriptInterface
        public void volumenA(int pct) {
            a.voz.volume(pct);
        }

        /** At least pct (web/volumen.js, before she speaks). */
        @JavascriptInterface
        public void volumenMinimo(int pct) {
            a.voz.atLeast(pct);
        }

        @JavascriptInterface
        public boolean silencio() {
            return a.voz.muted();
        }

        @JavascriptInterface
        public void silencioA(boolean on) {
            a.voz.mute(on);
        }
    }
}

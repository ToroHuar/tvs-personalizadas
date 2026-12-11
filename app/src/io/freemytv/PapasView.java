package io.freemytv;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Choreographer;
import android.view.KeyEvent;
import android.view.View;
import android.view.animation.Interpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The parents' home screen ("Modo Papás"), on when config.properties names them (papas_name). Their family photos fill
 * the screen and pass by themselves, at random; over them, a greeting by the hour signed by hand, the time, six big
 * tiles and "Seguir viendo". Approved mock-up: maquetas-lima/v5/papas.html?v=b (ToroHuar, 2026-12-06).
 *
 * Built to stay smooth on a weak TV (a 32-bit JVC with 2 GB): photos come ready to show (PapasFotos) and are decoded
 * straight to the GPU; the change of photo only animates opacity and scale; what's drawn over them sits on two hardware
 * layers: the still one (veil, greeting, time) redrawn only for the minute and the power-on writing, and the tiles and
 * cards (Movil), the only thing redrawn while the focus moves.
 * Everything is laid out on the TV's 1920x1080 and scaled by k.
 */
final class PapasView extends FrameLayout {
    static boolean on() {
        return !Config.PAPAS_NAME.trim().isEmpty();
    }

    // ---- the photo change (ronda 5): each photo stays 8 s, the next comes in over it with a 2.6 s fade (Fundido). The
    // mock-up's slow 4 % approach is off: measured on the JVC (2026-12-06), only the fade fits its GPU
    private static final long P = 8000, F = 2600, PRENDE = 1600;
    /**
     * Black before the welcome when the TV wakes: the JVC shows its first frame ~0.7 s after resuming us ("Screen on took
     * 705 ms") and its panel takes a moment more to light; started at once, the fade was over before anyone saw it.
     */
    private static final long NEGRO = 1300;
    /** From here down the veil over the photos is solid ink: the photos aren't drawn there (Capa.onDraw). */
    private static final float VISIBLE_H = .80f;
    /** The screensaver (Screensaver): the same photos and change, whole on the screen, with only who is in them. */
    private final boolean salva;
    private static final Interpolator FUNDE = new PathInterpolator(.45f, .05f, .25f, 1f);   // starts very slow, lands softly
    private static final Interpolator SUBE = new PathInterpolator(.22f, 1f, .36f, 1f);      // leaves fast, settles slow
    private static final Interpolator BAJA = new PathInterpolator(.55f, 0f, 1f, .45f);
    private static final Interpolator FOCO = new PathInterpolator(.2f, .8f, .2f, 1f);

    private static final String CABLEGO = "pe.econocable.tv", NETFLIX = "com.netflix.ninja", YOUTUBE = "com.google.android.youtube.tv";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor(r -> new Thread(r, "papas"));

    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final PapasFotos fotos;
    private final PapasFotos.Baraja baraja = new PapasFotos.Baraja();
    private final SharedPreferences prefs;
    private final Capa[] capas;
    private final Encima encima;
    private final Movil movil;
    private final Texto nombre, fecha;
    private final Todas todas;
    private final Texto aviso;
    private int turno;
    private float k = 1;
    private boolean prendido, apagado = true, enFrente;
    private long encendidoEn;   // uptime of the last welcome: a second resume right after it must not cut it short
    private int vuelta;         // which photo request is current: a late one is dropped instead of cutting in
    private final Paint fondo = new Paint();
    private PapasFotos.Foto lista;       // decoded and waiting for its turn
    private Bitmap listaBmp;

    PapasView(Activity a) {
        this(a, a);
    }

    /** As the screensaver: no greeting, tiles or apps, and nothing to open (activity null). */
    static PapasView salvapantallas(Context c) {
        return new PapasView(c, null);
    }

    private PapasView(Context a, Activity act) {
        super(a);
        activity = act;
        salva = act == null;
        Letras.init(a);
        prefs = a.getSharedPreferences("papas", Context.MODE_PRIVATE);
        setWillNotDraw(false);   // the dark background is drawn in onDraw, and only where no photo covers it
        fondo.setColor(0xff0b0908);
        setClipChildren(false);
        capas = new Capa[] {new Capa(a, salva ? 1f : VISIBLE_H), new Capa(a, salva ? 1f : VISIBLE_H)};
        for (Capa c : capas) addView(c, new LayoutParams(-1, -1));
        encima = new Encima(a);
        addView(encima, new LayoutParams(-1, -1));
        movil = new Movil(a);
        if (salva) movil.setVisibility(GONE);
        addView(movil, new LayoutParams(-1, -1));
        nombre = new Texto(a, Letras.corm(600, true), 58, 0xfffff3e0, true);
        fecha = new Texto(a, Letras.corm(500, true), 28, 0xffe0ccb0, salva);   // over the whole photo: a shadow too
        fecha.raya = true;
        addView(nombre, new LayoutParams(-1, -2));
        addView(fecha, new LayoutParams(-1, -2));
        aviso = new Texto(a, Letras.lex(400), 28, 0xfff7efe4, false);
        aviso.centrado = true;
        aviso.setAlpha(0);
        addView(aviso, new LayoutParams(-1, -2));
        todas = new Todas(a);
        todas.setVisibility(INVISIBLE);
        addView(todas, new LayoutParams(-1, -1));
        aviso.bringToFront();   // what they said stays readable over "¿Dónde quieren ver…?" too
        // The photos stack with translationZ 0/1 (mostrar); a FrameLayout draws by Z first, so everything over them sits
        // higher, or the incoming photo would cover the greeting and the tiles. No outline: no shadow.
        for (View v : new View[] {encima, movil, nombre, fecha, aviso, todas}) {
            v.setOutlineProvider(null);
            v.setTranslationZ(2);
        }
        fotos = PapasFotos.get(a);
    }

    /**
     * Told when the photo list changes. Set on each resume: the home screen and the screensaver share PapasFotos (one
     * process), and whichever is in front listens.
     */
    private final PapasFotos.Listener alLlegar = this::llegaron;

    private void llegaron() {
        baraja.added(fotos.fotos());
        if (enFrente && capas[turno].bmp == null) siguiente();   // the first photos just arrived
    }

    /**
     * The warm dark background: all of it while no photo is fully in (before the first one, at power-on); then only the
     * strip under the photos. Under an opaque photo it would be one more full screen to fill on every frame of the change,
     * and this TV's GPU is short.
     */
    @Override protected void onDraw(Canvas c) {
        float top = 0;
        for (Capa x : capas) if (x.cubre()) top = getHeight() * x.visible;   // a photo covers the top: only the strip below
        c.drawRect(0, top, getWidth(), getHeight(), fondo);
    }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        super.onSizeChanged(w, h, ow, oh);
        k = w / 1920f;
        place(nombre, salva ? 900 : 440);   // the screensaver: low, out of the faces' way
        place(fecha, salva ? 966 : 506);
        place(aviso, 1000);
        LayoutParams lp = (LayoutParams) movil.getLayoutParams();
        lp.topMargin = Math.round(Movil.TOP * k);
        lp.height = h - lp.topMargin;
        movil.setLayoutParams(lp);
    }

    private void place(Texto t, float top) {
        LayoutParams lp = (LayoutParams) t.getLayoutParams();
        lp.topMargin = Math.round((top - 20) * k);
        t.setLayoutParams(lp);
    }

    // MARK: - life

    void resume() {
        enFrente = true;
        fotos.setListener(alLlegar);
        encima.leer();
        fotos.refreshIfStale();
        if (!prendido || apagado) encender();
        else if (SystemClock.uptimeMillis() - encendidoEn > NEGRO + PRENDE + 2000) seguir();
        // else: the TV resumed us twice as it woke (seen on this JVC, 0.4 s apart); the welcome is still playing
        apagado = false;
    }

    void pause() {
        enFrente = false;
        if (oido != null) soltarOido();   // leaving the home screen: stop listening
        PowerManager pm = getContext().getSystemService(PowerManager.class);
        apagado = pm != null && !pm.isInteractive();   // the TV went off: next time it comes on, the whole welcome again
        main.removeCallbacksAndMessages(null);
        for (Capa c : capas) c.parar();
        encima.parar();
    }

    void destroy() {
        pause();
        fotos.dropListener(alLlegar);
    }

    /** The Home button: back to the first tile, the apps closed. */
    void inicio() {
        todas.cerrar(false);
        encima.enfocar(0, 0, true);
    }

    void verTodas() {
        todas.abrir();
    }

    /**
     * The TV comes on: black while the panel lights up (NEGRO), then the first photo comes out of black, then the rest,
     * and the signature writes itself.
     */
    private void encender() {
        prendido = true;
        encendidoEn = SystemClock.uptimeMillis();
        main.removeCallbacksAndMessages(null);
        removeCallbacks(arrancar);
        for (Capa c : capas) c.vaciar();
        invalidate();   // no photo yet: the dark background again
        lista = null;
        listaBmp = null;
        nombre.esconder();
        fecha.esconder();
        if (!salva) encima.antes();
        // on this view's queue: the TV pauses and resumes us twice as it wakes, and pause() empties `main`
        postDelayed(arrancar, apagado && !salva ? NEGRO : 0);
    }

    private final Runnable arrancar = this::empezar;

    private void empezar() {
        if (!enFrente) {   // left before it started: the next resume welcomes again
            prendido = false;
            return;
        }
        if (!salva) {
            encima.prender();
            encima.enfocar(0, 0, false);
        }
        siguienteDesde(true);
    }

    /** Back from an app: the photo on screen stays, and the next one comes at its time. */
    private void seguir() {
        if (capas[turno].bmp == null) {
            siguienteDesde(false);
            return;
        }
        main.postDelayed(this::siguiente, P);
        precargar();
    }

    private void siguiente() {
        siguienteDesde(false);
    }

    private void siguienteDesde(boolean prende) {
        main.removeCallbacksAndMessages(null);
        if (lista != null && listaBmp != null) {
            mostrar(lista, listaBmp, prende);
            lista = null;
            listaBmp = null;
            return;
        }
        PapasFotos.Foto f = baraja.next(fotos.fotos(), Fiesta.primero());
        if (f == null) return;   // no photos yet: the warm dark background, until PapasFotos brings some
        int mia = ++vuelta;
        IO.execute(() -> {
            Bitmap b = decodificar(f);
            main.post(() -> {
                if (!enFrente || mia != vuelta) return;
                if (b != null) mostrar(f, b, prende);
                else main.postDelayed(this::siguiente, 500);
            });
        });
    }

    /** The next photo, decoded now so that it is ready at its time (a 1080p JPEG takes a while on this TV). */
    private void precargar() {
        PapasFotos.Foto f = baraja.next(fotos.fotos(), Fiesta.primero());
        if (f == null) return;
        IO.execute(() -> {
            Bitmap b = decodificar(f);
            main.post(() -> {
                lista = f;
                listaBmp = b;
            });
        });
    }

    private static Bitmap decodificar(PapasFotos.Foto f) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.HARDWARE;   // straight to the GPU: nothing on the app's own memory
        try {
            return BitmapFactory.decodeFile(f.file.getPath(), o);
        } catch (RuntimeException | OutOfMemoryError e) {
            AppLog.w("papas: " + f.id + ": " + e);
            return null;
        }
    }

    private void mostrar(PapasFotos.Foto f, Bitmap b, boolean prende) {
        Capa vieja = capas[turno];
        turno ^= 1;
        Capa nueva = capas[turno];
        nueva.parar();
        nueva.poner(b);
        nueva.setTranslationZ(1);
        vieja.setTranslationZ(0);
        nueva.entrar(prende ? PRENDE : F, () -> {
            vieja.vaciar();
            invalidate();   // the new photo covers it all now: the background below stops being drawn (onDraw)
        });
        if (prende) {
            nombre.entrar(f.pie, 900);
            fecha.entrar(f.fecha, 900 + 260);
        } else {
            long llega = (long) (F * 0.36f);
            nombre.cambiar(f.pie, llega);
            fecha.cambiar(f.fecha, llega + 260);
        }
        main.postDelayed(this::siguiente, P);
        main.postDelayed(this::precargar, Math.max(F, PRENDE) + 200);
    }

    /**
     * The fade of a photo coming in, at half the screen's rate: its opacity changes on every other vsync. A 2.6 s fade
     * moves about 1 % per frame, so 30 even frames look the same as 60; and at 60 this JVC's pipeline stalls on about one
     * frame in ten waiting for a free buffer (dequeueBuffer ~17 ms, measured 2026-12-06), which is what the eye catches.
     */
    private static final class Fundido implements Choreographer.FrameCallback {
        private final View v;
        private final long ms;
        private final Runnable hecho;
        private long t0 = -1;
        private boolean corre, toca;

        Fundido(View v, long ms, Runnable hecho) {
            this.v = v;
            this.ms = ms;
            this.hecho = hecho;
        }

        void start() {
            corre = true;
            v.setAlpha(0);
            Choreographer.getInstance().postFrameCallback(this);
        }

        @Override public void doFrame(long nanos) {
            if (!corre) return;
            if (t0 < 0) t0 = nanos;
            float x = (nanos - t0) / 1e6f / ms;
            if (x >= 1) {
                fin();
                return;
            }
            toca = !toca;
            if (toca) v.setAlpha(FUNDE.getInterpolation(x));
            Choreographer.getInstance().postFrameCallback(this);
        }

        boolean isStarted() {
            return corre;
        }

        /** Jumps to the end: fully in, and the photo below let go. */
        void end() {
            if (!corre) return;
            Choreographer.getInstance().removeFrameCallback(this);
            fin();
        }

        private void fin() {
            corre = false;
            v.setAlpha(1);
            hecho.run();
        }
    }

    /** One photo at full screen. Only its opacity changes: the GPU fades it without drawing it again. */
    private static final class Capa extends View {
        Bitmap bmp;
        final float visible;   // the part of the photo drawn, from the top (VISIBLE_H; all of it as the screensaver)
        private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        private final Rect src = new Rect(), dst = new Rect();
        private Fundido funde;

        Capa(Context c, float visible) {
            super(c);
            this.visible = visible;
            setVisibility(INVISIBLE);
            setOutlineProvider(null);   // translationZ only to stack the new photo over the old one: no shadow
        }

        @Override public boolean hasOverlappingRendering() {
            return false;   // one picture: its opacity goes straight to it, with no extra layer
        }

        /** Covers the whole screen by itself: a photo (they come opaque from the Razer), fully faded in. */
        boolean cubre() {
            return bmp != null && getVisibility() == VISIBLE && getAlpha() >= 1f;
        }

        void poner(Bitmap b) {
            bmp = b;
            invalidate();
        }

        void entrar(long ms, Runnable hecho) {
            setAlpha(0);
            setVisibility(VISIBLE);
            funde = new Fundido(this, ms, hecho);
            funde.start();
        }

        /**
         * Stops where it is (another app in front, or the TV off). A fade still running jumps to its end, so the photo
         * below is let go. Only a running one, and the field cleared first: the end lets go of the other layer, and the two
         * layers must not empty each other back and forth.
         */
        void parar() {
            Fundido f = funde;
            funde = null;
            if (f != null && f.isStarted()) f.end();
        }

        void vaciar() {
            parar();
            setVisibility(INVISIBLE);
            bmp = null;
        }

        @Override protected void onDraw(Canvas c) {
            if (bmp == null) return;
            // Only the top 80 %: below it the veil over the photos (Encima.velo) is solid, and this TV's GPU is short,
            // so the hidden part isn't filled twice on every frame of the change.
            int h = Math.round(getHeight() * visible);
            src.set(0, 0, bmp.getWidth(), Math.round(bmp.getHeight() * visible));
            dst.set(0, 0, getWidth(), h);
            c.drawBitmap(bmp, src, dst, paint);
        }
    }

    /**
     * Today. A test build can force the day and month with papas_hoy ("24/12", or several separated by commas: they take
     * turns, one each minute, to see every season on the TV); the time of day stays the real one.
     */
    static Calendar hoy() {
        Calendar now = Calendar.getInstance();
        if (Config.PAPAS_HOY.isEmpty()) return now;
        String[] dias = Config.PAPAS_HOY.split(",");
        String[] dm = dias[(int) (System.currentTimeMillis() / 60_000 % dias.length)].trim().split("/");
        now.set(Calendar.MONTH, Integer.parseInt(dm[1]) - 1);
        now.set(Calendar.DAY_OF_MONTH, Integer.parseInt(dm[0]));
        return now;
    }

    /**
     * Their special days: Christmas (24 and 25/12), New Year's (31/12 and 1/1), Fiestas Patrias (28 and 29/7), Mother's
     * and Father's Day, and what papas_fechas names ("14/03 cumple Gordito; 20/09
     * aniversario"). That day the greeting says so, and the photos whose caption names who it's for come first.
     */
    static final class Fiesta {
        final String arriba, abajo;
        boolean estrellas = true;   // New Year's has its gold streamers and confetti instead (Temporada)
        private final String[] quienes;   // whose photos come first (all of them in one caption)
        private static int dia = -1;
        private static Fiesta hoy;

        private Fiesta(String arriba, String abajo, String... quienes) {
            this.arriba = arriba;
            this.abajo = abajo;
            this.quienes = quienes;
        }

        /** Today's, or null on an ordinary day. Worked out once a day. */
        static synchronized Fiesta hoy() {
            Calendar now = PapasView.hoy();
            int d = now.get(Calendar.YEAR) * 1000 + now.get(Calendar.DAY_OF_YEAR);
            if (d != dia) {
                dia = d;
                hoy = buscar(now.get(Calendar.DAY_OF_MONTH), now.get(Calendar.MONTH) + 1);
            }
            return hoy;
        }

        private static Fiesta buscar(int dd, int mm) {
            String nombre = Config.PAPAS_NAME.trim();
            List<String> cumples = new ArrayList<>();
            Fiesta suya = null;
            for (String f : Config.PAPAS_FECHAS.split(";")) {   // build.sh checked the form: "día/mes qué"
                String[] w = f.trim().split("\\s+", 3);
                if (w.length < 2) continue;
                String[] dm = w[0].split("/");
                boolean es = Integer.parseInt(dm[0]) == dd && Integer.parseInt(dm[1]) == mm;
                if (w[1].equals("cumple") && w.length == 3) {
                    cumples.add(w[2]);
                    if (es && suya == null) suya = new Fiesta("¡Feliz cumpleaños,", w[2] + "!", w[2]);
                } else if (w[1].equals("aniversario") && es && suya == null) suya = new Fiesta("¡Feliz aniversario,", nombre + "!");
            }
            if (suya != null && suya.quienes.length == 0) suya = new Fiesta(suya.arriba, suya.abajo, cumples.toArray(new String[0]));
            if (suya != null) return suya;
            // Mother's Day (2nd Sunday of May) and Father's Day (3rd Sunday of June), as in Peru, for who papas_mama and
            // papas_papa name; their photos come first
            if (mm == 5 && domingo(dd) == 2 && !Config.PAPAS_MAMA.isEmpty())
                return new Fiesta("¡Feliz Día de la Madre,", Config.PAPAS_MAMA + "!", Config.PAPAS_MAMA);
            if (mm == 6 && domingo(dd) == 3 && !Config.PAPAS_PAPA.isEmpty())
                return new Fiesta("¡Feliz Día del Padre,", Config.PAPAS_PAPA + "!", Config.PAPAS_PAPA);
            if (mm == 7 && (dd == 28 || dd == 29)) return new Fiesta("¡Felices Fiestas Patrias,", nombre + "!");
            if (mm == 12 && (dd == 24 || dd == 25)) return new Fiesta("¡Feliz Navidad,", nombre + "!", "Navidad");
            if ((mm == 12 && dd == 31) || (mm == 1 && dd == 1)) {
                Fiesta f = new Fiesta("¡Feliz Año Nuevo,", nombre + "!");
                f.estrellas = false;
                return f;
            }
            return null;
        }

        /** Which Sunday of its month today is (1 = the first), or 0 if it isn't a Sunday. */
        private static int domingo(int dd) {
            return PapasView.hoy().get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY ? (dd - 1) / 7 + 1 : 0;
        }

                /** Today's photos to show first, or null. */
        static java.util.function.Predicate<PapasFotos.Foto> primero() {
            Fiesta f = hoy();
            if (f == null || f.quienes.length == 0) return null;
            return foto -> {
                String pie = " " + llano(foto.pie) + " ";
                for (String q : f.quienes) if (!pie.contains(" " + llano(q) + " ")) return false;
                return true;
            };
        }

        /** Lower case, without accents, only letters and spaces: "Gordito, Nenita y Tony" → "gordito nenita y tony". */
        private static String llano(String s) {
            String n = java.text.Normalizer.normalize(s == null ? "" : s, java.text.Normalizer.Form.NFD);
            return n.replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}]+", " ").trim();
        }
    }

    /**
     * A line of text over the photos, right-aligned 100 px from the edge: who is in the photo and its date, like the back
     * of a photo. Each comes and goes with its own opacity and a small rise, on its own layer (drawn once per text).
     */
    private final class Texto extends View {
        final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        final Paint oro = new Paint(Paint.ANTI_ALIAS_FLAG);
        final float size;
        final boolean sombra;
        boolean raya, centrado;
        String texto = "";
        private final List<Animator> corriendo = new ArrayList<>();

        Texto(Context c, Typeface face, float size, int color, boolean sombra) {
            super(c);
            this.size = size;
            this.sombra = sombra;
            paint.setTypeface(face);
            paint.setColor(color);
            oro.setColor(0xcce8b86a);
            setLayerType(LAYER_TYPE_HARDWARE, null);
        }

        @Override protected void onMeasure(int w, int h) {
            setMeasuredDimension(MeasureSpec.getSize(w), Math.round(size * 1.6f * k + 40 * k));
        }

        @Override protected void onDraw(Canvas c) {
            if (texto.isEmpty()) return;
            paint.setTextSize(size * k);
            if (sombra) paint.setShadowLayer(16 * k, 0, 2 * k, 0xbf000000);
            else paint.setShadowLayer(10 * k, 0, 2 * k, 0x99000000);
            Paint.FontMetrics fm = paint.getFontMetrics();
            float lh = centrado ? size * 1.25f * k : (raya ? size * 1.21f : size) * k;
            float y = 20 * k + (lh - (fm.descent - fm.ascent)) / 2 - fm.ascent;
            float w = paint.measureText(texto);
            if (centrado) {
                float x = getWidth() / 2f, pw = w + 64 * k, ph = 64 * k;
                Paint fondo = new Paint(Paint.ANTI_ALIAS_FLAG);
                fondo.setColor(0xf51a1613);
                RectF r = new RectF(x - pw / 2, 20 * k + lh / 2 - ph / 2, x + pw / 2, 20 * k + lh / 2 + ph / 2);
                c.drawRoundRect(r, ph / 2, ph / 2, fondo);
                // a thin gold edge: it reads on its own over the "Seguir viendo" cards under it
                fondo.setStyle(Paint.Style.STROKE);
                fondo.setStrokeWidth(1.5f * k);
                fondo.setColor(0x8ce8b86a);
                c.drawRoundRect(r, ph / 2, ph / 2, fondo);
                paint.setShadowLayer(0, 0, 0, 0);
                c.drawText(texto, x - w / 2, y, paint);
                return;
            }
            float right = getWidth() - 100 * k;
            c.drawText(texto, right - w, y, paint);
            if (raya) {   // a short gold line before the date
                float x = right - w - 14 * k - 44 * k, ly = y - 0.32f * size * k;
                c.drawRect(x, ly - 0.75f * k, x + 44 * k, ly + 0.75f * k, oro);
            }
        }

        private void cancelar() {
            for (Animator a : corriendo) a.cancel();
            corriendo.clear();
            animate().cancel();
        }

        void esconder() {
            cancelar();
            setAlpha(0);
        }

        /** At power-on: only comes in. */
        void entrar(String t, long delay) {
            cancelar();
            llegar(t, delay);
        }

        /** With each photo: the old one goes in 0.6 s, the new one rises when the photo is a third of the way in. */
        void cambiar(String t, long delay) {
            cancelar();
            if (getAlpha() > 0.01f) {
                ObjectAnimator sale = ObjectAnimator.ofPropertyValuesHolder(this, PropertyValuesHolder.ofFloat(ALPHA, getAlpha(), 0),
                        PropertyValuesHolder.ofFloat(TRANSLATION_Y, getTranslationY(), -10 * k)).setDuration(600);
                sale.setInterpolator(BAJA);
                sale.start();
                corriendo.add(sale);
            }
            llegar(t, delay);
        }

        private void llegar(String t, long delay) {
            ValueAnimator llega = ValueAnimator.ofFloat(0, 1).setDuration(1200);
            llega.setStartDelay(delay);
            llega.setInterpolator(SUBE);
            llega.addListener(new AnimatorListenerAdapter() {
                @Override public void onAnimationStart(Animator a) {
                    texto = t == null ? "" : t;
                    invalidate();
                }
            });
            llega.addUpdateListener(a -> {
                float v = (float) a.getAnimatedValue();
                setAlpha(v);
                setTranslationY(14 * k * (1 - v));
            });
            llega.start();
            corriendo.add(llega);
        }

        /** A short notice ("No encuentro la caja Claro…"): comes, stays 6 s, goes. */
        void avisar(String t) {
            decir(t);
            animate().alpha(1).translationY(0).setStartDelay(0).setDuration(400).setInterpolator(SUBE).withEndAction(() ->
                    animate().alpha(0).setStartDelay(6000).setDuration(600).setInterpolator(BAJA).start()).start();
        }

        /** A line that stays until the next one: what Háblenle is hearing, word by word. */
        void decir(String t) {
            boolean viene = getAlpha() < 0.99f;
            cancelar();
            texto = t;
            invalidate();
            if (viene) setTranslationY(10 * k);
            // setStartDelay(0): the animator keeps the last notice's 6 s wait otherwise
            animate().alpha(1).translationY(0).setStartDelay(0).setDuration(viene ? 400 : 150).setInterpolator(SUBE).start();
        }
    }

    // MARK: - the tiles and the rest of what's over the photos

    private static final class Ficha {
        final String label, sub, pkg;
        final int kind;            // 0 app, 1 Claro (HDMI by CEC), 2 Más apps, 3 the microphone
        final int[] fondo;         // one color, or the two of its gradient (170°)
        Bitmap logo;
        float logoH, logoW;        // the logo's size on a resting tile (one of the two; 0 = by the other)
        String estado;             // a live sub line (Claro: "caja lista")
        boolean verde = true;      // the sub line's dot

        Ficha(int kind, String label, String sub, String pkg, int... fondo) {
            this.kind = kind;
            this.label = label;
            this.sub = sub;
            this.pkg = pkg;
            this.fondo = fondo;
        }
    }

    private static final class Tarjeta {
        String titulo, detalle;
        int color;
        float progreso = -1;
        Runnable abrir;
    }

    private final class Encima extends View {
        private final List<Ficha> fichas = new ArrayList<>();
        private volatile List<Tarjeta> tarjetas = new ArrayList<>();
        private int fila, col;              // where the focus is: row 0 the tiles, 1 "Seguir viendo"
        private float[] f = new float[0];   // how focused each tile is, 0..1
        private float[] fs = new float[0];  // and each card
        private float enFila = 1;           // 1: the focus is on the tiles (the "ESTÁS AQUÍ" pill shows)
        private float[] f0, fs0;
        private float enFila0;
        private ValueAnimator mueve, prende;
        private long prendeT = Long.MAX_VALUE / 4;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        private final Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        // reused on every frame of a focus move, so drawing allocates nothing
        private final RectF o = new RectF(), body = new RectF(), d = new RectF(), arco = new RectF(2, 6, 22, 26);
        private final Paint logoP = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG), sombraP = new Paint(Paint.FILTER_BITMAP_FLAG);
        private final Path tri = new Path(), clip = new Path();
        private final Rect src = new Rect();
        private final Path rubrica = new Path(), trozo = new Path(), corazon = new Path(), mic = new Path(), estrella = new Path();
        /** The stars of the special days: x, y in the mock-up's box (left 96, top 30) and their size. */
        private final int[][] ESTRELLAS = {{690, 28, 34}, {748, 92, 20}, {640, 250, 22}, {30, 8, 18}, {560, 40, 16}, {720, 190, 14}};
        private final PathMeasure medida;
        private Bitmap sombra;
        private int sombraS;
        private Shader velo1, velo2, velo3, sombraArriba;
        private final Runnable minuto = new Runnable() {
            @Override public void run() {
                invalidate();
                long now = System.currentTimeMillis();
                postDelayed(this, 60_000 - now % 60_000 + 50);
            }
        };

        Encima(Context c) {
            super(c);
            setLayerType(LAYER_TYPE_HARDWARE, null);
            rubrica.moveTo(6, 22);
            rubrica.cubicTo(60, 34, 120, 30, 170, 20);
            rubrica.cubicTo(220, 10, 250, 6, 292, 14);   // the SVG's "S 250 6, 292 14": its first control mirrored
            medida = new PathMeasure(rubrica, false);
            // a heart, 46 wide, its tip at (23, 42)
            corazon.moveTo(23, 42);
            corazon.cubicTo(8, 30, 0, 21, 0, 12);
            corazon.cubicTo(0, 5, 5.5f, 0, 12, 0);
            corazon.cubicTo(17, 0, 21, 3, 23, 7.5f);
            corazon.cubicTo(25, 3, 29, 0, 34, 0);
            corazon.cubicTo(40.5f, 0, 46, 5, 46, 12);
            corazon.cubicTo(46, 21, 38, 30, 23, 42);
            corazon.close();
            // the microphone, on a 24 x 34 grid
            mic.addRoundRect(new RectF(6, 0, 18, 22), 6, 6, Path.Direction.CW);
            mic.addRect(10.5f, 26, 13.5f, 32, Path.Direction.CW);
            mic.addRoundRect(new RectF(6, 31, 18, 34), 1.5f, 1.5f, Path.Direction.CW);
            // ✦: four points, radius 1, its sides curved in
            estrella.moveTo(0, -1);
            estrella.quadTo(.12f, -.12f, 1, 0);
            estrella.quadTo(.12f, .12f, 0, 1);
            estrella.quadTo(-.12f, .12f, -1, 0);
            estrella.quadTo(-.12f, -.12f, 0, -1);
            estrella.close();
            armarFichas();
        }

        private void armarFichas() {
            PackageManager pm = getContext().getPackageManager();
            if (HomeApps.launchIntent(pm, CABLEGO) != null)
                fichas.add(new Ficha(0, "CableGO", "en vivo", CABLEGO, 0xff2257d6, 0xff11308c));
            fichas.add(new Ficha(1, "Claro TV", "caja lista", null, 0xffd1262d, 0xff8e1118));
            if (HomeApps.launchIntent(pm, NETFLIX) != null) {
                Ficha n = new Ficha(0, "Netflix", null, NETFLIX, 0xff141414);
                n.logoH = 64;
                fichas.add(n);
            }
            if (HomeApps.launchIntent(pm, YOUTUBE) != null) {
                Ficha y = new Ficha(0, "YouTube", null, YOUTUBE, 0xff1a1a1a);
                y.logoW = 150;
                fichas.add(y);
            }
            Ficha mas = new Ficha(2, "Más apps", "todas", null, 0xff2a2420);
            fichas.add(mas);
            fichas.add(new Ficha(3, "Háblenle", "«pon la novela»", null, 0xff1a1613));
            f = new float[fichas.size()];
            f[0] = 1;
        }

        // ---- what changes outside: the Claro box, the cards, the weather

        private final HomeData.Listener clima = () -> post(this::invalidate);

        void leer() {
            removeCallbacks(minuto);
            post(minuto);
            HomeData data = HomeData.get(getContext());
            data.addListener(clima);
            data.refreshIfStale();
            if (!salva) for (Ficha x : fichas) if (x.pkg != null && x.label != null && x.logo == null && (x.logoH > 0 || x.logoW > 0)) {
                IO.execute(() -> {
                    Bitmap logo = null;
                    try {
                        logo = HomeApps.shelfLogoFor(getContext(), x.pkg);
                    } catch (RuntimeException e) {
                        AppLog.w("papas: logo " + x.pkg + " " + e);
                    }
                    Bitmap l = logo;
                    // On this view's own queue: pause() and encender() empty `main`, and at power-on the home screen
                    // pauses and resumes while the TV settles, which dropped the logos until the next resume.
                    post(() -> {
                        x.logo = l;
                        movil.invalidate();
                    });
                });
            }
            IO.execute(() -> {
                Claro claro = buscarClaro();
                List<Tarjeta> nuevas = armarTarjetas(claro);
                post(() -> {   // this view's queue, as the logos
                    for (Ficha x : fichas) if (x.kind == 1) {
                        x.estado = claro == null ? "buscar caja" : claro.item.connected ? "caja lista" : "HDMI " + claro.item.number;
                        x.verde = claro != null && claro.item.connected;
                    }
                    tarjetas = nuevas;
                    fs = Arrays2.resize(fs, nuevas.size());
                    if (fila == 1 && col >= nuevas.size()) enfocar(0, 0, false);
                    movil.invalidate();
                });
            });
        }

        void parar() {
            removeCallbacks(minuto);
            HomeData.get(getContext()).removeListener(clima);
            if (mueve != null && mueve.isStarted()) mueve.end();   // end() on a finished one would play it again
            if (prende != null && prende.isStarted()) prende.end();
        }

        /** Before the welcome: nothing over the dark background yet. */
        void antes() {
            if (prende != null) prende.cancel();   // its end shows everything: cancelled first, hidden after
            prendeT = 0;
            movil.setAlpha(0);
            invalidate();
        }

        /** Power-on: what's over the photos appears a little after the first photo; the signature writes itself. */
        void prender() {
            if (prende != null) prende.cancel();
            prendeT = 0;
            prende = ValueAnimator.ofFloat(0, 4000).setDuration(4000);
            prende.setInterpolator(null);
            prende.addUpdateListener(a -> {
                prendeT = (long) (float) a.getAnimatedValue();
                movil.setAlpha(aparece(prendeT));
                invalidate();
            });
            prende.addListener(new AnimatorListenerAdapter() {
                @Override public void onAnimationEnd(Animator a) {
                    prendeT = Long.MAX_VALUE / 4;
                    movil.setAlpha(1);
                    invalidate();
                }
            });
            movil.setAlpha(0);
            prende.start();
        }

        /** How far what's over the photos has come in, a little after the first photo. */
        private float aparece(long t) {
            return FUNDE.getInterpolation(cl((t - 500) / 1400f));
        }

        void enfocar(int fila, int col, boolean animado) {
            if (fila == 0) ultimaFicha = col;
            this.fila = fila;
            this.col = col;
            if (mueve != null) mueve.cancel();
            f0 = f.clone();
            fs0 = fs.clone();
            enFila0 = enFila;
            if (!animado) {
                aplicar(1);
                movil.invalidate();
                return;
            }
            mueve = ValueAnimator.ofFloat(0, 1).setDuration(300);
            mueve.setInterpolator(FOCO);
            mueve.addUpdateListener(a -> {
                aplicar((float) a.getAnimatedValue());
                movil.invalidate();
            });
            mueve.start();
        }

        private void aplicar(float v) {
            for (int i = 0; i < f.length; i++) {
                // on the cards row, the last tile stays big (nothing jumps), only its ring goes
                float target = (fila == 0 ? col : ultimaFicha) == i ? 1 : 0;
                f[i] = f0[i] + (target - f0[i]) * v;
            }
            for (int i = 0; i < fs.length; i++) {
                float target = fila == 1 && col == i ? 1 : 0;
                fs[i] = (i < fs0.length ? fs0[i] : 0) + (target - (i < fs0.length ? fs0[i] : 0)) * v;
            }
            float target = fila == 0 ? 1 : 0;
            enFila = enFila0 + (target - enFila0) * v;
        }

        private int ultimaFicha;
        /** A tile at rest and focused: 1.4x (330x210), not bigger, so the focused one doesn't cover the faces. */
        private static final float REPOSO_W = 236, REPOSO_H = 150, FOCO_W = 330, FOCO_H = 210;

        boolean onKey(KeyEvent e) {
            if (e.getAction() != KeyEvent.ACTION_DOWN) {
                int code = e.getKeyCode();
                return code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_BACK;
            }
            switch (e.getKeyCode()) {
                case KeyEvent.KEYCODE_DPAD_LEFT:
                    if (col > 0) enfocar(fila, col - 1, true);
                    return true;
                case KeyEvent.KEYCODE_DPAD_RIGHT:
                    if (col < (fila == 0 ? fichas.size() : tarjetas.size()) - 1) enfocar(fila, col + 1, true);
                    return true;
                case KeyEvent.KEYCODE_DPAD_DOWN:
                    if (fila == 0 && !tarjetas.isEmpty()) {
                        ultimaFicha = col;
                        enfocar(1, cercana(), true);
                    }
                    return true;
                case KeyEvent.KEYCODE_DPAD_UP:
                    if (fila == 1) enfocar(0, ultimaFicha, true);
                    return true;
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_NUMPAD_ENTER:
                    if (e.getRepeatCount() == 0) abrir();
                    return true;
                case KeyEvent.KEYCODE_BACK:
                    return true;   // on the home screen Back does nothing: nobody gets lost
                default:
                    return false;
            }
        }

        /** The card under the focused tile. */
        private int cercana() {
            float cx = 0, x = 100;
            for (int i = 0; i < fichas.size(); i++) {
                float w = REPOSO_W + (FOCO_W - REPOSO_W) * f[i];
                if (i == col) cx = x + w / 2;
                x += w + 22;
            }
            int best = 0;
            for (int i = 0; i < tarjetas.size(); i++) {
                float c = 100 + i * (412 + 22) + 206;
                if (Math.abs(c - cx) < Math.abs(100 + best * 434 + 206 - cx)) best = i;
            }
            return best;
        }

        private void abrir() {
            if (fila == 1) {
                if (col < tarjetas.size() && tarjetas.get(col).abrir != null) tarjetas.get(col).abrir.run();
                return;
            }
            Ficha x = fichas.get(col);
            switch (x.kind) {
                case 0: abrirApp(x.pkg); break;
                case 1: abrirClaro(); break;
                case 2: todas.abrir(); break;
                default: hablar(); break;
            }
        }

        // ---- drawing

        @Override protected void onDraw(Canvas c) {
            float W = getWidth(), H = getHeight();
            if (W == 0) return;
            if (salva) {   // the screensaver: only the time, the date and the weather, over a soft shade at the top
                // a warm dark pool behind the corner's words, fading out long before the faces
                if (sombraArriba == null) {
                    RadialGradient g = new RadialGradient(0, 0, 1, new int[] {a(0x0b0908, .78f), a(0x0b0908, .5f), a(0x0b0908, 0)},
                            new float[] {0, .5f, 1}, Shader.TileMode.CLAMP);
                    Matrix m = new Matrix();
                    m.setScale(.46f * W, .42f * H);
                    m.postTranslate(W - .13f * W, .12f * H);
                    g.setLocalMatrix(m);
                    sombraArriba = g;
                }
                q.setColor(0xff000000);
                q.setShader(sombraArriba);
                c.drawRect(.4f * W, 0, W, .55f * H, q);
                q.setShader(null);
                c.save();
                c.scale(k, k);
                reloj(c);
                c.restore();
                return;
            }
            velo(c, W, H);
            long t = prendeT;
            float ve = aparece(t);
            int capa = ve < 1 ? c.saveLayerAlpha(0, 0, W, H, Math.round(255 * ve)) : -1;
            c.save();
            c.scale(k, k);
            saludo(c, t);
            reloj(c);
            c.restore();
            if (capa >= 0) c.restoreToCount(capa);
        }

        /** Dark at the top and at the bottom, where the words go; the photo in the middle; warm corners like an old photo. */
        private void velo(Canvas c, float W, float H) {
            if (velo1 == null) {
                int ink = 0x0b0908;
                velo1 = new LinearGradient(0, 0, 0, H,
                        new int[] {a(ink, .80f), a(ink, .32f), a(ink, .10f), a(ink, .55f), a(ink, .93f), a(ink, 1)},
                        new float[] {0, .22f, .38f, .52f, .64f, VISIBLE_H}, Shader.TileMode.CLAMP);
                velo2 = new LinearGradient(0, 0, W, 0, new int[] {a(ink, .55f), a(ink, 0)}, new float[] {0, .45f}, Shader.TileMode.CLAMP);
                // radial-gradient(120% 90% at 55% 35%, transparent 55%, rgba(30,14,6,.55) 100%): an ellipse 1.2 W x 0.9 H
                RadialGradient v = new RadialGradient(0, 0, 1.2f * W, new int[] {a(0x1e0e06, 0), a(0x1e0e06, 0), a(0x1e0e06, .55f)},
                        new float[] {0, .55f, 1}, Shader.TileMode.CLAMP);
                Matrix m = new Matrix();
                m.setScale(1, 0.9f * H / (1.2f * W));
                m.postTranslate(.55f * W, .35f * H);
                v.setLocalMatrix(m);
                velo3 = v;
            }
            q.setColor(0xff000000);   // a shader is drawn with the paint's alpha: it must be opaque, whatever came before
            q.setShader(velo1);
            c.drawRect(0, 0, W, H, q);
            q.setShader(velo2);
            c.drawRect(0, 0, W, H, q);
            q.setShader(velo3);
            c.drawRect(0, 0, W, H, q);
            q.setShader(null);
        }

        private Temporada temporada;
        private final Paint temporadaP = new Paint(Paint.FILTER_BITMAP_FLAG);

        /** Today's season adornments, painted once a day (or when the name or the scale changes); null out of season. */
        private Temporada temporada(String quien, Typeface nombre, float fin, float base, float hx, float hy) {
            int tipo = Temporada.de(hoy());
            if (tipo == Temporada.NINGUNA) return temporada = null;
            if (temporada == null || !temporada.es(Temporada.clave(tipo, quien, k)))
                temporada = new Temporada(tipo, nombre, quien, fin, base, hx, hy, k);
            return temporada;
        }

        private void saludo(Canvas c, long t) {
            Fiesta fiesta = Fiesta.hoy();
            String hola, quien;
            if (fiesta != null) {   // their day: "¡Feliz Navidad, / Gorditos!" among still gold stars
                hola = fiesta.arriba;
                quien = fiesta.abajo;
            } else {
                int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
                hola = (h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches") + ",";
                quien = Config.PAPAS_NAME;
            }
            // the heart, still (B): right of the name, its bottom at the middle of the name's capitals
            Typeface nombre = Letras.corm(700, false);
            p.setTypeface(nombre);
            p.setTextSize(168);
            float fin = p.measureText(quien), base = baseline(112, 168 * .82f);
            float hx = 100 + fin + 18, hy = base - 84 * .55f - 42;
            Temporada tem = temporada(quien, nombre, fin, base, hx, hy);
            if (tem != null && tem.atras != null) c.drawBitmap(tem.atras, null, tem.atrasR, temporadaP);   // garland, cobweb
            if (fiesta != null && fiesta.estrellas) {
                p.setTypeface(Letras.corm(500, true));
                p.setTextSize(58);
                estrellas(c, hx + 46, tem == null ? null : tem.evita, 100 + p.measureText(hola));
            }
            texto(c, hola, Letras.corm(500, true), 58, fiesta != null ? 0xfff3d9a8 : 0xffefe2cf, 100, 52, 58, false);
            p.setShadowLayer(40, 0, 6, 0x73000000);
            texto(c, quien, nombre, 168, 0xfffff3e0, 100, 112, 168 * .82f, false);
            p.setShadowLayer(0, 0, 0, 0);
            if (tem != null && tem.nieve != null) c.drawBitmap(tem.nieve, null, tem.nieveR, temporadaP);   // snow on the letters
            if (tem != null && tem.conCorazon) c.drawBitmap(tem.joya, null, tem.joyaR, temporadaP);   // the season's heart
            else {
                c.save();
                c.translate(hx, hy);
                q.setColor(0xffe8b86a);
                c.drawPath(corazon, q);
                c.restore();
            }
            if (tem != null && tem.gorro != null) {   // the hat settles on the heart while the greeting comes in
                float g = SUBE.getInterpolation(cl((t - 1300) / 1300f));
                temporadaP.setAlpha(Math.round(255 * FUNDE.getInterpolation(cl((t - 1300) / 600f))));
                c.save();
                c.translate(0, -22 * (1 - g));
                c.rotate(-10 * (1 - g), hx + 13, hy + 3);
                c.drawBitmap(tem.gorro, null, tem.gorroR, temporadaP);
                c.restore();
                temporadaP.setAlpha(255);
            }
            // "con cariño, Tony" writes itself, left to right, and a hand-drawn flourish appears under it
            float e = SUBE.getInterpolation(cl((t - 900) / 2200f));
            float esc = -8 + e * 112;   // % of the text's width: up to here it's written, with a 6 % soft edge
            p.setTypeface(Letras.corm(500, true));
            p.setTextSize(34);
            float w = p.measureText(Config.PAPAS_SIGN);
            float x0 = 106, top = 265.8f, b = baseline(top, 34 * 1.21f);
            if (esc >= 106) p.setShader(null);
            else {
                float edge = x0 + w * esc / 100;
                p.setShader(new LinearGradient(edge, 0, edge + w * .06f, 0, 0xffcbb79c, 0x00cbb79c, Shader.TileMode.CLAMP));
            }
            p.setColor(0xffcbb79c);
            c.drawText(Config.PAPAS_SIGN, x0, b, p);
            p.setShader(null);
            float rub = FUNDE.getInterpolation(cl((t - 2600) / 1300f));
            if (rub > 0) {
                q.setStyle(Paint.Style.STROKE);
                q.setStrokeWidth(2.2f);
                q.setStrokeCap(Paint.Cap.ROUND);
                q.setColor(0xd9e8b86a);
                trozo.reset();
                medida.getSegment(0, medida.getLength() * rub, trozo, true);
                c.save();
                c.translate(104, top + 40);
                c.drawPath(trozo, q);
                c.restore();
                q.setStyle(Paint.Style.FILL);
            }
        }

        /**
         * Mock-up v6 ?v=navidad: six still stars (✦) around the name, spread to where the name and its heart end. A star
         * that would touch the season's adornment (evita: x, y, radius) moves just past its right side, and one that would
         * land on the greeting's first line (which ends at holaFin) moves just past its end.
         */
        private void estrellas(Canvas c, float fin, float[] evita, float holaFin) {
            float sx = (fin - 96) / 680f;   // the mock-up's "Gorditos!♥" ends 680 px into the stars' box
            q.setStyle(Paint.Style.FILL);
            q.setColor(a(0xe8b86a, .85f));
            q.setShadowLayer(14, 0, 0, a(0xe8b86a, .55f));
            for (int[] e : ESTRELLAS) {
                float fs = e[2], cx = 96 + e[0] * sx + .42f * fs, cy = 30 + e[1] + .62f * fs;
                if (evita != null && Math.hypot(cx - evita[0], cy - evita[1]) < evita[2]) {
                    cx = evita[0] + evita[2] * .9f;
                    cy = evita[1] + evita[2] + fs * .6f;
                }
                // nor over the line above the name ("¡Feliz Día de la Madre,"): a short name squeezes the stars onto it
                if (cy > 52 && cy < 116 && cx > 100 && cx < holaFin + 16) cx = holaFin + 28 + fs * .4f;
                c.save();
                c.translate(cx, cy);
                c.scale(.42f * fs, .42f * fs);
                c.drawPath(estrella, q);
                c.restore();
            }
            q.setShadowLayer(0, 0, 0, 0);
        }

        private void reloj(Canvas c) {
            Calendar now = hoy();   // the real time; a test build may force the date
            int h12 = now.get(Calendar.HOUR) == 0 ? 12 : now.get(Calendar.HOUR);
            String hora = h12 + ":" + String.format(Locale.US, "%02d", now.get(Calendar.MINUTE));
            String ampm = now.get(Calendar.AM_PM) == Calendar.AM ? "am" : "pm";
            float right = 1820, top = 58, lh = 136 * .82f;
            p.setTypeface(Letras.corm(500, true));
            p.setTextSize(44);
            float wa = p.measureText(ampm);
            p.setTypeface(Letras.corm(600, false));
            p.setTextSize(136);
            p.setFontFeatureSettings("'lnum'");   // full-height figures: Cormorant's old-style "10" reads as "IO"
            float wh = p.measureText(hora);
            float b = baseline(top, lh);
            p.setColor(0xfffff6ea);
            c.drawText(hora, right - wa - 8 - wh, b, p);
            p.setFontFeatureSettings(null);
            p.setTypeface(Letras.corm(500, true));
            p.setTextSize(44);
            p.setColor(0xffd9c7ae);
            c.drawText(ampm, right - wa, b, p);
            // the date, and the weather
            String[] dias = {"Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"};
            String[] meses = {"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"};
            String fecha = dias[now.get(Calendar.DAY_OF_WEEK) - 1] + " " + now.get(Calendar.DAY_OF_MONTH) + " de " + meses[now.get(Calendar.MONTH)];
            float dTop = top + lh + 16;
            texto(c, fecha, Letras.lex(400), 29, 0xffe3d4be, right, dTop, 29 * 1.25f, true);
            HomeData.Weather wx = HomeData.get(getContext()).weather;
            if (wx != null && !Double.isNaN(wx.temp)) {
                String clima = Math.round(wx.temp) + "° · " + (Config.CITY.isEmpty() ? "" : Config.CITY);
                float wTop = dTop + 29 * 1.25f + 8;
                float tw = texto(c, clima, Letras.lex(400), 29, 0xffe3d4be, right, wTop, 29 * 1.25f, true);
                String sym = Symbols.weather(wx.code, wx.isDay);
                float size = Symbols.pointSizeForHeight(getContext(), sym, 32);
                Symbols.draw(getContext(), c, sym, right - tw - 10 - 17, wTop + 29 * 1.25f / 2, size, 0xffe3d4be);
            }
        }

        private void repisa(Canvas c) {
            float x = 100, mid = 612 + 120;
            float aquiX = 0, aquiB = 0;
            for (int i = 0; i < fichas.size(); i++) {
                float v = f[i];
                float w = REPOSO_W + (FOCO_W - REPOSO_W) * v, h = REPOSO_H + (FOCO_H - REPOSO_H) * v;
                r.set(x, mid - h / 2, x + w, mid + h / 2);
                float aro = fila == 0 ? v : v * enFila;
                ficha(c, fichas.get(i), r, v, aro);
                aquiX += (x + w / 2) * v;
                aquiB += r.bottom * v;
                x += w + 22;
            }
            if (enFila > 0.01f) aqui(c, aquiX, aquiB - 20, enFila);
        }

        private void ficha(Canvas c, Ficha x, RectF r, float v, float aro) {
            float rad = 24 + 6 * v;
            sombra(c, r, rad, 14 + 16 * v, 30 + 30 * v, .5f + .2f * v);
            if (aro > 0) {   // the focus: a white ring and a soft halo
                q.setStyle(Paint.Style.STROKE);
                q.setColor(a(0xffffff, .18f * aro));
                q.setStrokeWidth(8);
                o.set(r.left - 11, r.top - 11, r.right + 11, r.bottom + 11);
                c.drawRoundRect(o, rad + 11, rad + 11, q);
                q.setColor(a(0xffffff, aro));
                q.setStrokeWidth(7);
                o.set(r.left - 3.5f, r.top - 3.5f, r.right + 3.5f, r.bottom + 3.5f);
                c.drawRoundRect(o, rad + 3.5f, rad + 3.5f, q);
                q.setStyle(Paint.Style.FILL);
            }
            q.setColor(a(0xffffff, .14f + .06f * v));   // the thin light on the top edge
            c.drawRoundRect(r, rad, rad, q);
            body.set(r.left, r.top + 1, r.right, r.bottom);
            if (x.fondo.length > 1) {   // 170°: from the top, a little to the right
                double ang = Math.toRadians(170 - 90);
                float cx = r.centerX(), cy = r.centerY();
                float len = (float) (Math.abs(r.width() * Math.cos(ang)) + Math.abs(r.height() * Math.sin(ang))) / 2;
                float dx = (float) Math.cos(ang) * len, dy = (float) Math.sin(ang) * len;
                q.setColor(0xff000000);   // opaque paint: the faint top-edge light just above would fade the whole gradient
                q.setShader(new LinearGradient(cx - dx, cy - dy, cx + dx, cy + dy, x.fondo[0], x.fondo[1], Shader.TileMode.CLAMP));
            } else q.setColor(x.fondo[0]);
            c.drawRoundRect(body, rad, rad, q);
            q.setShader(null);
            if (x.kind == 3) {   // the microphone: a gold edge and its icon
                q.setStyle(Paint.Style.STROKE);
                q.setStrokeWidth(2);
                q.setColor(0x8ce8b86a);
                o.set(r.left + 1, r.top + 1, r.right - 1, r.bottom - 1);
                c.drawRoundRect(o, rad - 1, rad - 1, q);
                q.setStyle(Paint.Style.FILL);
                float s = 1.25f * (1 + .2f * v);
                c.save();
                c.translate(r.right - (22 + 6 * v) - 24 * s, r.top + 20 + 6 * v);
                c.scale(s, s);
                q.setColor(0xffe8b86a);
                c.drawPath(mic, q);
                q.setStyle(Paint.Style.STROKE);
                q.setStrokeWidth(3);
                c.drawArc(arco, 0, 180, false, q);
                q.setStyle(Paint.Style.FILL);
                c.restore();
            }
            if (x.logo != null && (x.logoH > 0 || x.logoW > 0)) {
                float lw, lh;
                float scale = r.height() / REPOSO_H;
                if (x.logoH > 0) { lh = x.logoH * scale; lw = lh * x.logo.getWidth() / x.logo.getHeight(); }
                else { lw = x.logoW * scale; lh = lw * x.logo.getHeight() / x.logo.getWidth(); }
                d.set(r.centerX() - lw / 2, r.centerY() - lh / 2, r.centerX() + lw / 2, r.centerY() + lh / 2);
                c.drawBitmap(x.logo, null, d, logoP);
            } else if (x.label != null) {   // a logo not lifted yet: its name
                boolean mic = x.kind == 3;
                float pad = 22 + 8 * v, bottom = r.bottom - (20 + 6 * v);
                float ns = 44 + 20 * v, ss = mic ? 25 + v : 23 + 3 * v;   // the sub line big enough to read from the sofa
                String sub = x.estado != null ? x.estado : x.sub;
                float subLh = (mic ? ss * 1.21f : ss * 1.25f);
                float subTop = bottom - subLh;
                float nBottom = subTop - 10, nTop = nBottom - ns * .9f;
                texto(c, x.label, Letras.corm(700, false), ns, 0xffffffff, r.left + pad, nTop, ns * .9f, false);
                if (sub != null) {
                    float sx = r.left + pad;
                    if (!mic) {
                        float dot = 11, cy = subTop + subLh / 2;
                        int col = v > .5f ? 0xffff4b43 : x.verde && x.kind != 2 ? 0xff5be38f : 0xffa8998a;
                        if (v > 0) {
                            q.setColor(a(0xff4b43, .25f * v));
                            c.drawCircle(sx + dot / 2, cy, dot / 2 + 5 * v, q);
                        }
                        q.setColor(col);
                        c.drawCircle(sx + dot / 2, cy, dot / 2, q);
                        sx += dot + 9;
                    }
                    texto(c, sub, mic ? Letras.corm(500, true) : Letras.lex(400), ss, mic ? 0xffe8b86a : 0xebffffff, sx, subTop, subLh, false);
                }
            }
            if (v < 1) {   // tiles without the focus a little darker (brightness .82)
                q.setColor(a(0, .18f * (1 - v)));
                c.drawRoundRect(r, rad, rad, q);
            }
        }

        /** "▲ ESTÁS AQUÍ", centered under the focused tile. */
        private void aqui(Canvas c, float cx, float top, float alpha) {
            p.setTypeface(Letras.nunito());
            p.setTextSize(30);
            p.setLetterSpacing(.14f);
            String s = "ESTÁS AQUÍ";
            float tw = p.measureText(s) - .14f * 30;   // CSS leaves the last letter's spacing out of the line
            float w = 24 + 24 + 14 + tw + 30, h = 30 + 26;
            RectF pill = body;
            pill.set(cx - w / 2, top, cx + w / 2, top + h);
            sombra(c, pill, h / 2, 10, 26, .45f * alpha);
            q.setColor(a(0xffffff, alpha));
            c.drawRoundRect(pill, h / 2, h / 2, q);
            q.setColor(a(0x140c08, alpha));
            tri.reset();
            float tx = pill.left + 24, ty = pill.centerY();
            tri.moveTo(tx, ty + 8.5f);
            tri.lineTo(tx + 24, ty + 8.5f);
            tri.lineTo(tx + 12, ty - 8.5f);
            tri.close();
            c.drawPath(tri, q);
            p.setColor(a(0x140c08, alpha));
            Paint.FontMetrics fm = p.getFontMetrics();
            c.drawText(s, tx + 24 + 14, ty - (fm.ascent + fm.descent) / 2, p);
            p.setLetterSpacing(0);
        }

        private void seguirViendo(Canvas c) {
            List<Tarjeta> list = tarjetas;
            if (list.isEmpty()) return;
            float x = texto(c, "Seguir viendo", Letras.lex(600), 28, 0xfff7efe4, 100, 898, 35, false);
            float b = baseline(898, 35);   // on the label's baseline
            p.setTypeface(Letras.lex(400));
            p.setTextSize(23);
            p.setColor(0xffb9a994);
            c.drawText("donde se quedaron", 100 + x + 14, b, p);
            for (int i = 0; i < list.size() && i < 4; i++) {
                Tarjeta t = list.get(i);
                float v = i < fs.length ? fs[i] : 0;
                float left = 100 + i * (412 + 22);
                r.set(left, 940, left + 412, 1052);
                if (v > 0) {
                    q.setStyle(Paint.Style.STROKE);
                    q.setStrokeWidth(5);
                    q.setColor(a(0xffffff, v));
                    o.set(r.left - 2.5f, r.top - 2.5f, r.right + 2.5f, r.bottom + 2.5f);
                    c.drawRoundRect(o, 22.5f, 22.5f, q);
                    q.setStyle(Paint.Style.FILL);
                }
                q.setColor(v > 0 ? mezcla(0xff1a1613, 0xff2a241f, v) : 0xff1a1613);
                c.drawRoundRect(r, 20, 20, q);
                c.save();
                clip.reset();
                clip.addRoundRect(r, 20, 20, Path.Direction.CW);
                c.clipPath(clip);
                q.setColor(t.color);
                c.drawRect(r.left, r.top, r.left + 8, r.bottom, q);
                c.restore();
                q.setStyle(Paint.Style.STROKE);
                q.setStrokeWidth(1.5f);
                q.setColor(0x14fff0dc);
                o.set(r.left + .75f, r.top + .75f, r.right - .75f, r.bottom - .75f);
                c.drawRoundRect(o, 19.25f, 19.25f, q);
                q.setStyle(Paint.Style.FILL);
                // title and detail, centered in the card (6 px higher, as in the mock-up)
                float tl = 36, dl = 22 * 1.25f, total = tl + 6 + dl, top = r.centerY() - 3 - total / 2;
                c.save();
                c.clipRect(r.left, r.top, r.right - 24, r.bottom);
                texto(c, t.titulo, Letras.corm(700, false), 36, 0xfff7efe4, left + 32, top, tl, false);
                texto(c, t.detalle, Letras.lex(400), 22, 0xffcbbba6, left + 32, top + tl + 6, dl, false);
                c.restore();
                if (t.progreso >= 0) {
                    RectF bar = o;
                    bar.set(left + 32, 1052 - 16 - 5, left + 412 - 24, 1052 - 16);
                    q.setColor(0x1affffff);
                    c.drawRoundRect(bar, 3, 3, q);
                    bar.right = bar.left + bar.width() * t.progreso;
                    q.setColor(0xffe5483b);
                    c.drawRoundRect(bar, 3, 3, q);
                }
            }
        }

        // ---- small helpers

        /** Draws a line of text in a CSS-like box (top, line height); returns its width. */
        private float texto(Canvas c, String s, Typeface face, float size, int color, float x, float top, float lh, boolean right) {
            p.setTypeface(face);
            p.setTextSize(size);
            p.setColor(color);
            float w = p.measureText(s);
            c.drawText(s, right ? x - w : x, baseline(top, lh), p);
            return w;
        }

        private float baseline(float top, float lh) {
            Paint.FontMetrics fm = p.getFontMetrics();
            return top + (lh - (fm.descent - fm.ascent)) / 2 - fm.ascent;
        }

        /**
         * A soft shadow under a rounded box, from one blurred square drawn once and stretched in nine pieces (a blur
         * filter in every frame is what made the LG stutter).
         */
        private void sombra(Canvas c, RectF box, float rad, float dy, float blur, float alpha) {
            if (sombra == null) {
                int s = 64;
                sombraS = s;
                sombra = Bitmap.createBitmap(4 * s, 4 * s, Bitmap.Config.ALPHA_8);
                Canvas b = new Canvas(sombra);
                Paint sp = new Paint(Paint.ANTI_ALIAS_FLAG);
                sp.setMaskFilter(new BlurMaskFilter(s * .85f, BlurMaskFilter.Blur.NORMAL));
                b.drawRoundRect(new RectF(s, s, 3 * s, 3 * s), s * .45f, s * .45f, sp);
            }
            int s = sombraS;
            float m = blur;   // how far the shadow spreads outside the box
            RectF d = this.d;
            d.set(box.left - m, box.top - m + dy, box.right + m, box.bottom + m + dy);
            float e = Math.min(2 * m, Math.min(d.width(), d.height()) / 2);   // corner size on screen
            Paint sp = sombraP;
            sp.setColor(a(0, alpha));
            int[] xs = {0, 2 * s, 2 * s + 1, 4 * s};
            float[] dx = {d.left, d.left + e, d.right - e, d.right};
            float[] dyy = {d.top, d.top + e, d.bottom - e, d.bottom};
            RectF dst = o;   // the box is never o: ficha draws its ring with o only after its shadow
            for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
                src.set(xs[i], xs[j], xs[i + 1], xs[j + 1]);
                dst.set(dx[i], dyy[j], dx[i + 1], dyy[j + 1]);
                if (dst.width() > 0 && dst.height() > 0) c.drawBitmap(sombra, src, dst, sp);
            }
        }
    }

    /**
     * The tiles and "Seguir viendo", on their own hardware layer over Encima's, only as tall as they are. Moving the focus
     * redraws just this: with one layer for all, every frame of the move drew the whole screen's veils and the name's
     * blurred shadow again, ~55 ms of GPU a frame on the JVC (measured 2026-12-10: 73 ms p50, ~13 fps).
     */
    private final class Movil extends View {
        /** Where it starts, on the 1920x1080 layout: above the focused tile's shadow (597) and ring (612). */
        static final float TOP = 585;

        Movil(Context c) {
            super(c);
            setLayerType(LAYER_TYPE_HARDWARE, null);
        }

        @Override protected void onDraw(Canvas c) {
            if (getWidth() == 0) return;
            c.save();
            c.scale(k, k);
            c.translate(0, -TOP);
            encima.repisa(c);
            encima.seguirViendo(c);
            c.restore();
        }
    }

    private static float cl(float v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    private static int a(int rgb, float alpha) {
        return (Math.round(cl(alpha) * 255) << 24) | (rgb & 0xffffff);
    }

    private static int mezcla(int x, int y, float v) {
        int r = Math.round(Color.red(x) + (Color.red(y) - Color.red(x)) * v);
        int g = Math.round(Color.green(x) + (Color.green(y) - Color.green(x)) * v);
        int b = Math.round(Color.blue(x) + (Color.blue(y) - Color.blue(x)) * v);
        return Color.rgb(r, g, b);
    }

    private static final class Arrays2 {
        static float[] resize(float[] a, int n) {
            float[] out = new float[n];
            System.arraycopy(a, 0, out, 0, Math.min(a.length, n));
            return out;
        }
    }

    // MARK: - opening things

    private void abrirApp(String pkg) {
        HomeApps.Item it = new HomeApps.Item();
        it.kind = HomeApps.APP;
        it.pkg = pkg;
        if (!HomeApps.open(activity, it, null)) aviso.avisar("No se pudo abrir");
        else Recent.note(activity, pkg);
    }

    private static final class Claro {
        final HomeApps.Item item;

        Claro(HomeApps.Item item) {
            this.item = item;
        }
    }

    /**
     * The Claro box, wherever it is plugged in (the HDMI ports change): 1) the input whose HDMI-CEC name says "Claro";
     * 2) with the box off, the last port it was seen on; 3) none.
     */
    private Claro buscarClaro() {
        List<HomeApps.Item> inputs;
        try {
            inputs = HomeApps.allInputs(getContext());
        } catch (RuntimeException e) {
            return null;
        }
        for (HomeApps.Item it : inputs) {
            if (it.kind == HomeApps.INPUT && it.label != null && it.label.toLowerCase(Locale.ROOT).contains("claro")) {
                prefs.edit().putString("claro", it.inputId).apply();
                return new Claro(it);
            }
        }
        String id = prefs.getString("claro", "");
        for (HomeApps.Item it : inputs) if (it.kind == HomeApps.INPUT && id.equals(it.inputId)) return new Claro(it);
        return null;
    }

    private void abrirClaro() {
        IO.execute(() -> {
            Claro claro = buscarClaro();
            main.post(() -> {
                if (claro == null) aviso.avisar("No encuentro la caja Claro. ¿Está prendida?");
                else if (!HomeApps.open(activity, claro.item, null)) aviso.avisar("No se pudo abrir la caja Claro");
            });
        });
    }

    private SpeechRecognizer oido;

    /**
     * Háblenle: we listen ourselves (Google's recogniser through SpeechRecognizer, on the TV's microphone) and act on
     * what they say, so "pon Amor eterno" opens their show from "Seguir viendo" in the right episode. Google's own
     * screen for this never hands the words back on this TV, and its route to Netflix needs the stock launcher.
     */
    private void hablar() {
        Context c = getContext();
        if (c.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
                || !SpeechRecognizer.isRecognitionAvailable(c)) {
            asistente();
            return;
        }
        if (oido != null) oido.destroy();
        oido = SpeechRecognizer.createSpeechRecognizer(c);
        oido.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(android.os.Bundle b) { aviso.decir("Los escucho… ¿qué quieren ver?"); }
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rms) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onEvent(int type, android.os.Bundle b) {}
            @Override public void onPartialResults(android.os.Bundle b) {
                List<String> va = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (va != null && !va.isEmpty() && !va.get(0).trim().isEmpty()) aviso.decir(dicho(va.get(0)));
            }
            @Override public void onError(int error) {
                AppLog.w("papas: voz error " + error);
                aviso.avisar(error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                        ? "No los escuché bien. Prueben otra vez." : "El micrófono no está listo");
                soltarOido();
            }
            @Override public void onResults(android.os.Bundle b) {
                voz(b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION));
                soltarOido();
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        try {
            oido.startListening(i);
        } catch (RuntimeException e) {
            AppLog.w("papas: voz " + e.getMessage());
            soltarOido();
            asistente();
        }
    }

    /** What they said into the remote's microphone (Google's screen heard it, RemoteKeys.onWindow): do it. */
    void oirDicho(String dicho) {
        aviso.decir(dicho(dicho));
        voz(java.util.Collections.singletonList(dicho));
    }

    /** Their words as they read at the bottom: «pon amor eterno». */
    private static String dicho(String t) {
        return "«" + t.trim() + "»";
    }

    private static java.io.File marcaGoogle(Context c) {
        return new java.io.File(c.getFilesDir(), "papas-a-google");
    }

    /** Háblenle sent them to Google itself in the last 15 s (its screen then isn't the remote's microphone). */
    static boolean fueAGoogle(Context c) {
        return System.currentTimeMillis() - marcaGoogle(c).lastModified() < 15_000;
    }

    private void aGoogle(Intent i) {
        try {
            java.io.File f = marcaGoogle(getContext());
            new java.io.FileOutputStream(f).close();
            f.setLastModified(System.currentTimeMillis());
        } catch (java.io.IOException e) {
            AppLog.w("papas: marca google " + e);
        }
        activity.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private void soltarOido() {
        main.post(() -> {
            if (oido != null) {
                oido.destroy();
                oido = null;
            }
        });
    }

    private void asistente() {
        try {
            aGoogle(new Intent(Intent.ACTION_ASSIST));
        } catch (RuntimeException e) {
            aviso.avisar("El micrófono no está listo");
        }
    }

    /** What they said (best guesses first), from Háblenle's listening. */
    private void voz(List<String> dicho) {
        if (dicho == null || dicho.isEmpty()) return;
        Context c = getContext().getApplicationContext();
        IO.execute(() -> {
            List<WatchNext.Item> viendo = new ArrayList<>();
            try {
                if (WatchNext.allowed(c)) viendo = WatchNext.load(c);
            } catch (RuntimeException e) {
                AppLog.w("papas: voz watch next " + e);
            }
            Orden o = Orden.leer(dicho, viendo);
            AppLog.w("papas: voz \"" + dicho.get(0) + "\" -> " + o);
            main.post(() -> cumplir(o, dicho.get(0)));
        });
    }

    /** Does what they asked, with their words staying readable at the bottom and what we do after them. */
    private void cumplir(Orden o, String dicho) {
        String oi = dicho(dicho) + "  ·  ";
        boolean hayApp = o.app != null && HomeApps.launchIntent(activity.getPackageManager(), o.app) != null;
        if (o.serie != null) {
            aviso.avisar(oi + "Abriendo " + o.serie.title);
            abrirSeguir(o.serie);
        } else if (o.claro) {
            aviso.avisar(oi + "Prendiendo la caja Claro");
            abrirClaro();
        } else if (hayApp && o.consulta.isEmpty()) {
            aviso.avisar(oi + "Abriendo " + nombreApp(o.app));
            abrirApp(o.app);
        } else if (o.consulta.isEmpty()) {
            aviso.avisar("No entendí " + dicho(dicho) + ". Prueben otra vez.");
        } else {
            // any other show: where it is among their apps (JustWatch), and they choose when it's in several
            aviso.decir(oi + "Buscando dónde está…");
            Context c = getContext().getApplicationContext();
            IO.execute(() -> {
                Donde.Hallazgo h = Donde.buscar(c, o.consulta);
                main.post(() -> elegir(o, oi, h));
            });
        }
    }

    private void elegir(Orden o, String oi, Donde.Hallazgo h) {
        if (!enFrente) return;   // they went elsewhere meanwhile
        List<Donde.Opcion> ops = new ArrayList<>(h == null ? java.util.Collections.emptyList() : h.opciones);
        String titulo = h != null && h.titulo != null && !h.titulo.isEmpty() ? h.titulo : o.consulta;
        if (o.app != null) {   // "… en Netflix": only there, if it's there
            for (Donde.Opcion op : ops) {
                if (op.pkg.equals(o.app)) {
                    ops = java.util.Collections.singletonList(op);
                    break;
                }
            }
        }
        if (ops.isEmpty()) {
            boolean netflix = NETFLIX.equals(o.app);
            aviso.avisar(oi + "No lo encontré en sus apps · Buscando en " + (netflix ? "Netflix" : "YouTube"));
            ir(Donde.buscarEn(netflix ? NETFLIX : YOUTUBE, o.consulta));
        } else if (ops.size() == 1) {
            aviso.avisar(oi + "Abriendo " + titulo + " en " + ops.get(0).app);
            ir(ops.get(0).abrir);
        } else {
            StringBuilder en = new StringBuilder();
            for (int i = 0; i < ops.size(); i++) en.append(i == 0 ? "" : i == ops.size() - 1 ? " y " : ", ").append(ops.get(i).app);
            aviso.avisar(oi + "Está en " + en);
            todas.elegir(titulo, ops);
        }
    }

    private void ir(Intent i) {
        try {
            activity.startActivity(new Intent(i).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) {
            AppLog.w("papas: ir " + e);
            aviso.avisar("No se pudo abrir");
        }
    }

    private String nombreApp(String pkg) {
        try {
            PackageManager pm = activity.getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return pkg;
        }
    }

    /** What a spoken phrase asks for: one of their shows in "Seguir viendo", the Claro box, or an app. */
    static final class Orden {
        WatchNext.Item serie;
        String app;
        boolean claro;
        String consulta = "";   // the words left once "pon", "en Netflix"… are gone: the show they want

        private static final java.util.Set<String> RELLENO = new java.util.HashSet<>(java.util.Arrays.asList(
                "pon", "ponme", "ponle", "poner", "pone", "abre", "abrir", "abreme", "quiero", "queremos", "ver", "mira",
                "mirar", "la", "el", "los", "las", "un", "una", "de", "del", "en", "a", "al", "y", "por", "favor",
                "novela", "serie", "pelicula", "capitulo", "programa", "sigue", "seguir", "continua", "continuar",
                "netflix", "youtube", "you", "tube", "busca", "buscar", "buscame", "ponnos", "quisiera", "me", "nos", "lo",
                "claro", "cable", "canal", "canales", "tv", "television", "television"));

        static Orden leer(List<String> dichos, List<WatchNext.Item> viendo) {
            Orden o = new Orden();
            float mejor = 0;
            for (String dicho : dichos) {
                String d = " " + plano(dicho) + " ";
                if (o.app == null) {
                    if (d.contains(" netflix ")) o.app = NETFLIX;
                    else if (d.contains(" youtube ") || d.contains(" you tube ")) o.app = YOUTUBE;
                    else if (d.contains(" cable ") || d.contains(" canales ") || d.contains(" canal ")) o.app = CABLEGO;
                    else if (d.contains(" claro ")) o.claro = true;
                }
                List<String> resto = palabras(d);
                if (o.consulta.isEmpty()) o.consulta = String.join(" ", resto);
                for (WatchNext.Item it : viendo) {
                    if (it.title == null || o.app != null && !o.app.equals(it.pkg)) continue;
                    List<String> t = palabras(plano(it.title));
                    if (t.isEmpty()) continue;
                    int hay = 0;
                    for (String w : t) if (resto.contains(w)) hay++;
                    float s = hay / (float) t.size();
                    if (s > mejor) {
                        mejor = s;
                        o.serie = it;
                    }
                }
                // "pon la novela" alone: their show at the front of "Seguir viendo", not a YouTube video
                if (o.serie == null && resto.isEmpty() && (d.contains(" novela ") || d.contains(" serie "))) {
                    for (WatchNext.Item it : viendo) {
                        if (!YOUTUBE.equals(it.pkg)) {
                            o.serie = it;
                            mejor = 1;
                            break;
                        }
                    }
                }
            }
            if (mejor < 0.6f) o.serie = null;
            if (o.serie != null || o.claro) o.app = null;
            return o;
        }

        static String plano(String s) {
            String n = java.text.Normalizer.normalize(s.toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFD);
            return n.replaceAll("\\p{M}+", "").replaceAll("[^a-z0-9 ]+", " ").replaceAll(" +", " ").trim();
        }

        static List<String> palabras(String plano) {
            List<String> out = new ArrayList<>();
            for (String w : plano.split(" ")) if (!w.isEmpty() && !RELLENO.contains(w)) out.add(w);
            return out;
        }

        @Override public String toString() {
            return serie != null ? "serie " + serie.title + " (" + serie.pkg + ")" : claro ? "Claro"
                    : (app != null ? "app " + app + " " : "") + (consulta.isEmpty() ? "" : "busca \"" + consulta + "\"");
        }
    }

    /** "Seguir viendo": their show where they left it (Android TV's Watch Next), the cable, and the boxes on HDMI. */
    private List<Tarjeta> armarTarjetas(Claro claro) {
        List<Tarjeta> out = new ArrayList<>();
        Context c = getContext();
        try {
            if (WatchNext.allowed(c)) {
                for (WatchNext.Item it : WatchNext.load(c)) {
                    if (out.size() >= 2) break;
                    Tarjeta t = new Tarjeta();
                    t.titulo = it.title;
                    String app = it.app != null ? it.app : "";
                    t.detalle = it.episode != null && !it.episode.isEmpty() ? app + " · " + it.episode : app;
                    t.color = NETFLIX.equals(it.pkg) ? 0xffe5483b : YOUTUBE.equals(it.pkg) ? 0xffff3b30 : 0xffe8b86a;
                    t.progreso = it.progress();
                    t.abrir = () -> abrirSeguir(it);
                    out.add(t);
                }
            }
        } catch (RuntimeException e) {
            AppLog.w("papas: watch next " + e);
        }
        if (HomeApps.launchIntent(c.getPackageManager(), CABLEGO) != null) {
            Tarjeta t = new Tarjeta();
            t.titulo = "El último canal";
            t.detalle = "CableGO · en vivo";
            t.color = 0xff2f6bf0;
            t.abrir = () -> abrirApp(CABLEGO);
            out.add(t);
        }
        if (claro != null) {
            Tarjeta t = new Tarjeta();
            t.titulo = "Caja Claro";
            t.detalle = "HDMI " + claro.item.number + (claro.item.connected ? " · encendida" : " · apagada");
            t.color = 0xffd1262d;
            t.abrir = this::abrirClaro;
            out.add(t);
        }
        // other boxes on HDMI that are on (the WIN box, for films)
        try {
            for (HomeApps.Item it : HomeApps.allInputs(c)) {
                if (out.size() >= 4) break;
                if (it.kind != HomeApps.INPUT || !it.connected || claro != null && it.inputId.equals(claro.item.inputId)) continue;
                String l = it.label == null ? "" : it.label;
                boolean win = l.toLowerCase(Locale.ROOT).matches(".*(win|vicnenis|zte).*");
                Tarjeta t = new Tarjeta();
                t.titulo = win ? "Caja WIN" : l;
                t.detalle = (win ? "Películas · " : "") + "HDMI " + it.number;
                t.color = 0xff8a6cf0;
                t.abrir = () -> {
                    if (!HomeApps.open(activity, it, null)) aviso.avisar("No se pudo abrir " + t.titulo);
                };
                out.add(t);
            }
        } catch (RuntimeException ignored) {
        }
        return out;
    }

    private void abrirSeguir(WatchNext.Item it) {
        Intent link = it.intent == null ? null : HomeView.linkIntent(it.intent, it.pkg);
        if (link != null && link.resolveActivity(activity.getPackageManager()) != null) {
            try {
                activity.startActivity(link.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (RuntimeException e) {
                AppLog.w("papas: seguir " + e.getMessage());
            }
        }
        abrirApp(it.pkg);
    }

    // MARK: - keys

    boolean onKey(KeyEvent e) {
        if (todas.getVisibility() == VISIBLE) return todas.onKey(e);
        return encima.onKey(e);
    }

    // MARK: - All the apps ("Más apps")

    private final class Todas extends View {
        private final List<String[]> apps = new ArrayList<>();
        private String titulo = "Todas las apps";
        private Map<String, Intent> destinos;   // choosing where to watch a show (elegir): what each app opens
        private final Map<String, Drawable> arte = new HashMap<>();
        private int foco;
        private float scroll, scrollTo;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        private final RectF r = new RectF();
        private static final int COLS = 5;
        private static final float CW = 300, CH = 169, GAP = 34, LEFT = 100, TOP = 230;
        private ValueAnimator anda;

        Todas(Context c) {
            super(c);
            setLayerType(LAYER_TYPE_HARDWARE, null);
        }

        void abrir() {
            apps.clear();
            for (String[] a : HomeApps.launchable(getContext())) {
                if (HomeMode.PKG.equals(a[0]) || HomeApps.isHidden(a[0])) continue;
                apps.add(a);
            }
            Collections.sort(apps, (x, y) -> x[1].compareToIgnoreCase(y[1]));
            // The store first: where new apps come from, and the easiest to find
            String tienda = HomeApps.storePackage(getContext());
            for (int i = 0; tienda != null && i < apps.size(); i++) {
                if (tienda.equals(apps.get(i)[0])) {
                    apps.add(0, apps.remove(i));
                    break;
                }
            }
            titulo = "Todas las apps";
            destinos = null;
            mostrarse();
        }

        /** "¿Dónde quieren ver One Piece?": the apps it's in, and they pick one. */
        void elegir(String show, List<Donde.Opcion> ops) {
            apps.clear();
            destinos = new HashMap<>();
            for (Donde.Opcion op : ops) {
                apps.add(new String[] {op.pkg, op.app});
                destinos.put(op.pkg, op.abrir);
            }
            titulo = "¿Dónde quieren ver " + show + "?";
            mostrarse();
        }

        private void mostrarse() {
            foco = 0;
            scroll = scrollTo = 0;
            setAlpha(0);
            setScaleX(.98f);
            setScaleY(.98f);
            setVisibility(VISIBLE);
            animate().alpha(1).scaleX(1).scaleY(1).setDuration(320).setInterpolator(SUBE).withEndAction(null).start();
            invalidate();
        }

        void cerrar(boolean animado) {
            if (getVisibility() != VISIBLE) return;
            if (!animado) {
                animate().cancel();
                setVisibility(INVISIBLE);
                arte.clear();
                return;
            }
            animate().alpha(0).scaleX(.98f).scaleY(.98f).setDuration(260).setInterpolator(BAJA).withEndAction(() -> {
                setVisibility(INVISIBLE);
                arte.clear();
            }).start();
        }

        boolean onKey(KeyEvent e) {
            if (e.getAction() != KeyEvent.ACTION_DOWN) return true;
            int n = apps.size();
            switch (e.getKeyCode()) {
                case KeyEvent.KEYCODE_BACK: cerrar(true); return true;
                case KeyEvent.KEYCODE_DPAD_LEFT: if (foco % COLS > 0) mover(foco - 1); return true;
                case KeyEvent.KEYCODE_DPAD_RIGHT: if (foco % COLS < COLS - 1 && foco + 1 < n) mover(foco + 1); return true;
                case KeyEvent.KEYCODE_DPAD_UP: if (foco >= COLS) mover(foco - COLS); return true;
                case KeyEvent.KEYCODE_DPAD_DOWN: if (foco + COLS < n) mover(foco + COLS); else if (foco / COLS < (n - 1) / COLS) mover(n - 1); return true;
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_NUMPAD_ENTER:
                    if (e.getRepeatCount() == 0 && foco < n) {
                        String pkg = apps.get(foco)[0];
                        if (destinos != null) {
                            aviso.avisar("Abriendo en " + apps.get(foco)[1]);
                            ir(destinos.get(pkg));
                        } else abrirApp(pkg);
                        cerrar(false);
                    }
                    return true;
                default: return false;
            }
        }

        private void mover(int i) {
            foco = i;
            float rowTop = TOP + (i / COLS) * (CH + 58 + GAP);
            float target = scrollTo;
            if (rowTop - target > 1080 - CH - 120) target = rowTop - (1080 - CH - 120);
            if (rowTop - target < TOP) target = rowTop - TOP;
            if (target != scrollTo) {
                scrollTo = target;
                if (anda != null) anda.cancel();
                anda = ValueAnimator.ofFloat(scroll, target).setDuration(320);
                anda.setInterpolator(FOCO);
                anda.addUpdateListener(a -> {
                    scroll = (float) a.getAnimatedValue();
                    invalidate();
                });
                anda.start();
            }
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            c.drawColor(0xf00b0908);
            c.save();
            c.scale(k, k);
            p.setTypeface(Letras.corm(700, false));
            p.setTextSize(destinos != null ? 72 : 84);
            p.setColor(0xfffff3e0);
            String t = titulo;
            while (p.measureText(t) > 1920 - 2 * LEFT && t.length() > 8) t = t.substring(0, t.length() - 3) + "…?";
            c.drawText(t, LEFT, 150, p);
            if (destinos != null) {   // how to choose, for whoever is holding the remote
                p.setTypeface(Letras.lex(400));
                p.setTextSize(28);
                p.setColor(0xffa8998a);
                c.drawText("Elijan con las flechas del control y aprieten OK  ·  Atrás para salir", LEFT, 196, p);
                p.setTypeface(Letras.corm(700, false));
            }
            c.clipRect(0, TOP - 40, 1920, 1080);
            c.translate(0, -scroll);
            PackageManager pm = getContext().getPackageManager();
            for (int i = 0; i < apps.size(); i++) {
                float x = LEFT + (i % COLS) * (CW + GAP + 10), y = TOP + (i / COLS) * (CH + 58 + GAP);
                if (y - scroll > 1080 || y + CH + 58 - scroll < TOP - 40) continue;
                r.set(x, y, x + CW, y + CH);
                boolean f = i == foco;
                if (f) {
                    Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
                    ring.setStyle(Paint.Style.STROKE);
                    ring.setStrokeWidth(6);
                    ring.setColor(0xffffffff);
                    c.drawRoundRect(new RectF(r.left - 3, r.top - 3, r.right + 3, r.bottom + 3), 21, 21, ring);
                }
                Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
                bg.setColor(0xff1a1613);
                c.drawRoundRect(r, 18, 18, bg);
                String pkg = apps.get(i)[0];
                Drawable d = arte.get(pkg);
                if (d == null && !arte.containsKey(pkg)) {
                    try {
                        d = pm.getApplicationBanner(pkg);
                        if (d == null) d = pm.getApplicationIcon(pkg);
                    } catch (PackageManager.NameNotFoundException | RuntimeException ignored) {
                    }
                    arte.put(pkg, d);
                }
                if (d != null) {
                    c.save();
                    Path clip = new Path();
                    clip.addRoundRect(r, 18, 18, Path.Direction.CW);
                    c.clipPath(clip);
                    boolean banner = d.getIntrinsicWidth() > d.getIntrinsicHeight() * 1.3f;
                    if (banner) d.setBounds(Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom));
                    else {
                        int s = 110;
                        d.setBounds(Math.round(r.centerX() - s / 2f), Math.round(r.centerY() - s / 2f), Math.round(r.centerX() + s / 2f), Math.round(r.centerY() + s / 2f));
                    }
                    d.draw(c);
                    c.restore();
                }
                if (!f) {
                    bg.setColor(0x2e000000);
                    c.drawRoundRect(r, 18, 18, bg);
                }
                p.setTypeface(f ? Letras.lex(600) : Letras.lex(400));
                p.setTextSize(24);
                p.setColor(f ? 0xfffff3e0 : 0xffa8998a);
                String label = apps.get(i)[1];
                while (p.measureText(label) > CW && label.length() > 3) label = label.substring(0, label.length() - 2) + "…";
                c.drawText(label, x, y + CH + 38, p);
            }
            c.restore();
        }
    }

    // MARK: - letters

    /** The mock-up's letters (OFL): Cormorant Garamond for the words that matter, Lexend for the small print. */
    static final class Letras {
        private static final Map<String, Typeface> CACHE = new HashMap<>();
        private static android.content.res.AssetManager assets;

        static void init(Context c) {
            assets = c.getAssets();
        }

        static Typeface corm(int weight, boolean italic) {
            return font(italic ? "fonts/papas/CormorantItalic.ttf" : "fonts/papas/Cormorant.ttf", weight, italic);
        }

        static Typeface lex(int weight) {
            return font("fonts/papas/Lexend.ttf", weight, false);
        }

        static Typeface nunito() {
            return font("fonts/papas/NunitoSans.ttf", 1000, false);
        }

        private static Typeface font(String path, int weight, boolean italic) {
            String key = path + weight;
            Typeface t = CACHE.get(key);
            if (t != null) return t;
            try {
                t = new Typeface.Builder(assets, path).setFontVariationSettings("'wght' " + weight)
                        .setWeight(Math.min(weight, 1000)).setItalic(italic).build();
            } catch (RuntimeException e) {
                t = null;
            }
            if (t == null) t = Typeface.create(Typeface.SERIF, weight >= 600 ? Typeface.BOLD : Typeface.NORMAL);
            CACHE.put(key, t);
            return t;
        }
    }
}

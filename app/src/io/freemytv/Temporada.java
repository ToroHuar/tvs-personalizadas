package io.freemytv;

import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import java.nio.ByteBuffer;
import java.util.Calendar;

/**
 * The season's adornments of the parents' home screen (mock-up maquetas-lima/v7/temporadas.html, chosen by Tony on
 * 2026-12-10): December a garland of still lights across the top, snow resting on the name's letters and a Santa hat on
 * the gold heart; New Year's (31/12 and 1/1) gold streamers and confetti; October the heart turns into a pumpkin with a
 * carved heart, with a faint cobweb in the corner and a little gold spider; July a cockade; February a second heart.
 *
 * Everything is still. Each piece is painted once a day into a bitmap (in the 1920 x 1080 canvas's units times k), so
 * the greeting's layer, which is redrawn once a minute, only pastes them: no cost per frame. The only movement is the
 * hat settling on the heart during the power-on welcome, which already redraws every frame for its 4 s.
 */
final class Temporada {
    static final int NINGUNA = 0, NAVIDAD = 1, ANIO = 2, HALLOWEEN = 3, PATRIAS = 4, AMOR = 5;

    /** Which season a date is in. New Year's wins over December on the 31st. */
    static int de(Calendar dia) {
        int d = dia.get(Calendar.DAY_OF_MONTH), m = dia.get(Calendar.MONTH) + 1;
        if ((m == 12 && d == 31) || (m == 1 && d == 1)) return ANIO;
        switch (m) {
            case 12: return NAVIDAD;
            case 10: return HALLOWEEN;
            case 7: return PATRIAS;
            case 2: return AMOR;
            default: return NINGUNA;
        }
    }

    final int tipo;
    /** Behind the greeting's words (garland, cobweb and spider), over them (snow), and at the heart. */
    Bitmap atras, nieve, joya, gorro;
    final RectF atrasR = new RectF(), nieveR = new RectF(), joyaR = new RectF(), gorroR = new RectF();
    /** The joya replaces the plain gold heart (it carries its own). */
    boolean conCorazon;
    /** Where the special day's stars mustn't go: x, y, radius; or null. */
    float[] evita;
    private final String clave;

    private static final Paint P = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final Path CORAZON = new Path();
    static {
        CORAZON.moveTo(23, 42);   // the same heart as PapasView's: 46 wide, its tip at (23, 42)
        CORAZON.cubicTo(8, 30, 0, 21, 0, 12);
        CORAZON.cubicTo(0, 5, 5.5f, 0, 12, 0);
        CORAZON.cubicTo(17, 0, 21, 3, 23, 7.5f);
        CORAZON.cubicTo(25, 3, 29, 0, 34, 0);
        CORAZON.cubicTo(40.5f, 0, 46, 5, 46, 12);
        CORAZON.cubicTo(46, 21, 38, 30, 23, 42);
        CORAZON.close();
    }
    private static final int ORO = 0xffe8b86a;

    static String clave(int tipo, String quien, float k) {
        return tipo + "|" + quien + "|" + k;
    }

    boolean es(String clave) {
        return clave.equals(this.clave);
    }

    /**
     * Paints today's pieces. name: the big name's typeface at 168 px; quien: the name as drawn at x 100; base: its
     * baseline; the heart's box is 46 x 42 at (hx, hy). All in the 1920 x 1080 canvas's units.
     */
    Temporada(int tipo, Typeface name, String quien, float fin, float base, float hx, float hy, float k) {
        this.tipo = tipo;
        this.clave = clave(tipo, quien, k);
        switch (tipo) {
            case NAVIDAD:
                atrasR.set(0, 0, 1920, 96);
                atras = capa(atrasR, k, false, c -> guirnalda(c));
                nieveR.set(80, base - 210, 100 + fin + 24, base + 24);
                nieve = capa(nieveR, k, true, c -> nieve(c, name, quien, base, k));
                gorroR.set(hx - 24, hy - 46, hx + 64, hy + 26);
                gorro = capa(gorroR, k, true, c -> gorrito(c, hx, hy));
                evita = new float[] {hx + 50, hy - 18, 44};
                break;
            case ANIO:
                joyaR.set(hx - 60, hy - 120, hx + 420, hy + 150);
                joya = capa(joyaR, k, true, c -> serpentinas(c, hx, hy));
                encima(joya, joyaR, k, c -> {
                    confeti(c, hx, hy);
                    corazon(c, hx, hy, 1, ORO, 0);
                });
                conCorazon = true;
                evita = new float[] {hx + 200, hy, 200};
                break;
            case HALLOWEEN:
                atrasR.set(0, 0, Math.max(340, hx + 130), hy + 40);
                atras = capa(atrasR, k, false, c -> telarana(c));
                encima(atras, atrasR, k, c -> c.drawBitmap(capa(atrasR, k, true, d -> arana(d, hx + 86, hy - 8)), null, atrasR, null));
                joyaR.set(hx - 30, hy - 50, hx + 80, hy + 64);
                joya = capa(joyaR, k, true, c -> calabaza(c, hx, hy));
                conCorazon = true;
                evita = new float[] {hx + 25, hy + 14, 48};
                break;
            case PATRIAS:
                joyaR.set(hx - 40, hy - 40, hx + 90, hy + 112);
                joya = capa(joyaR, k, true, c -> escarapela(c, hx, hy));
                conCorazon = true;
                evita = new float[] {hx + 23, hy + 21, 56};
                break;
            case AMOR:
                joyaR.set(hx - 10, hy - 40, hx + 84, hy + 50);
                joya = capa(joyaR, k, false, c -> {
                    corazon(c, hx + 22, hy - 16, .72f, 0xfff2c4ad, 14);
                    corazon(c, hx, hy, 1, ORO, 0);
                });
                conCorazon = true;
                evita = new float[] {hx + 34, hy, 40};
                break;
            default:
                break;
        }
    }

    // ---- bitmaps

    interface Dibujo {
        void en(Canvas c);
    }

    /** A bitmap of the box r (canvas units) at k, drawn in canvas units; with sombra, a soft drop shadow under all of it. */
    private static Bitmap capa(RectF r, float k, boolean sombra, Dibujo d) {
        Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(r.width() * k)), Math.max(1, Math.round(r.height() * k)), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(k, k);
        c.translate(-r.left, -r.top);
        d.en(c);
        if (!sombra) return b;
        // the mock-up's feDropShadow(dy 3, std 3, black at .45), once for the whole piece so overlaps don't darken
        Paint blur = new Paint();
        blur.setMaskFilter(new BlurMaskFilter(Math.max(1, 6 * k), BlurMaskFilter.Blur.NORMAL));
        int[] off = new int[2];
        Bitmap a = b.extractAlpha(blur, off);
        Bitmap out = Bitmap.createBitmap(b.getWidth(), b.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas o = new Canvas(out);
        Paint sp = new Paint();
        sp.setColor(0x73000000);
        o.drawBitmap(a, off[0], off[1] + 3 * k, sp);
        o.drawBitmap(b, 0, 0, null);
        a.recycle();
        b.recycle();
        return out;
    }

    /** Draws more on top of a bitmap made by capa, in canvas units. */
    private static void encima(Bitmap b, RectF r, float k, Dibujo d) {
        Canvas c = new Canvas(b);
        c.scale(k, k);
        c.translate(-r.left, -r.top);
        d.en(c);
    }

    // ---- pieces (ported 1:1 from the mock-up's SVG)

    private static Paint fill(int color) {
        P.reset();
        P.setAntiAlias(true);
        P.setStyle(Paint.Style.FILL);
        P.setColor(color);
        return P;
    }

    private static Paint stroke(int color, float w) {
        P.reset();
        P.setAntiAlias(true);
        P.setStyle(Paint.Style.STROKE);
        P.setStrokeWidth(w);
        P.setStrokeCap(Paint.Cap.ROUND);
        P.setStrokeJoin(Paint.Join.ROUND);
        P.setColor(color);
        return P;
    }

    private static int a(int rgb, float alpha) {
        return (Math.round(alpha * 255) << 24) | (rgb & 0xffffff);
    }

    private static void corazon(Canvas c, float x, float y, float s, int color, float rot) {
        c.save();
        c.translate(x, y);
        c.rotate(rot, 23, 21);
        c.scale(s, s);
        c.drawPath(CORAZON, fill(color));
        c.restore();
    }

    /** A radial gradient filling an ellipse's box like SVG's objectBoundingBox: center (fx, fy) and radius r of the box. */
    private static Shader radialCaja(float l, float t, float w, float h, float fx, float fy, float r, int[] col, float[] pos) {
        RadialGradient g = new RadialGradient(0, 0, 1, col, pos, Shader.TileMode.CLAMP);
        Matrix m = new Matrix();
        m.setScale(r * w, r * h);
        m.postTranslate(l + fx * w, t + fy * h);
        g.setLocalMatrix(m);
        return g;
    }

    private static Path p(float... xy) {
        // "M x y C x1 y1 x2 y2 x y ..." with only cubics after the first point
        Path s = new Path();
        s.moveTo(xy[0], xy[1]);
        for (int i = 2; i + 5 < xy.length; i += 6) s.cubicTo(xy[i], xy[i + 1], xy[i + 2], xy[i + 3], xy[i + 4], xy[i + 5]);
        return s;
    }

    /** December: a thin gold wire in swags from the top edge, with still glass bulbs that glow warm. */
    private static void guirnalda(Canvas c) {
        float[] anclas = {-60, 400, 860, 1320, 1780, 2240};
        float hondo = 44;
        int[] col = {0xffffd27a, 0xffe2493f, 0xfffff1d6, 0xff62b27e};
        Path wire = new Path();
        for (int i = 0; i < anclas.length - 1; i++) {
            float a = anclas[i], b = anclas[i + 1], m = (a + b) / 2;
            wire.moveTo(a, -6);
            wire.quadTo(m, hondo * 2 - 6, b, -6);
        }
        c.drawPath(wire, stroke(a(0xc99a55, .8f), 1.6f));
        int n = 0;
        RectF o = new RectF();
        for (int i = 0; i < anclas.length - 1; i++) {
            float a = anclas[i], b = anclas[i + 1], m = (a + b) / 2;
            for (float t = .08f; t < .95f; t += .118f) {
                float x = (1 - t) * (1 - t) * a + 2 * t * (1 - t) * m + t * t * b;
                float y = (1 - t) * (1 - t) * -6 + 2 * t * (1 - t) * (hondo * 2 - 6) + t * t * -6;
                if (x < -10 || x > 1930) continue;
                int cc = col[n++ % 4];
                Paint g = fill(0xff000000);
                g.setShader(new RadialGradient(x, y + 13, 20, a(0xffd98a, .55f), a(0xffd98a, 0), Shader.TileMode.CLAMP));
                c.drawCircle(x, y + 13, 20, g);
                o.set(x - 3.2f, y, x + 3.2f, y + 5);
                c.drawRoundRect(o, 1.2f, 1.2f, fill(0xff6d5a3c));
                o.set(x - 5, y + 5, x + 5, y + 20);
                c.drawOval(o, fill(cc));
                o.set(x - 3, y + 6.9f, x - .2f, y + 12.1f);
                c.drawOval(o, fill(a(0xffffff, .7f)));
            }
        }
    }

    /**
     * December: snow resting on the name. The top edge of each letter (measured once in a bitmap of the text) gets a
     * soft layer where it's nearly flat, thicker in the middle of each stretch, as snow would settle.
     */
    private static void nieve(Canvas c, Typeface name, String quien, float base, float k) {
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTypeface(name);
        t.setTextSize(168 * k);
        float top = base - 200;   // the text bitmap covers 200 above the baseline and 30 under it
        int w = Math.round((t.measureText(quien) + 20 * k)), h = Math.round(230 * k);
        Bitmap mask = Bitmap.createBitmap(w, h, Bitmap.Config.ALPHA_8);
        new Canvas(mask).drawText(quien, 0, 200 * k, t);
        ByteBuffer buf = ByteBuffer.allocate(mask.getRowBytes() * h);
        mask.copyPixelsToBuffer(buf);
        byte[] px = buf.array();
        int row = mask.getRowBytes();
        mask.recycle();
        int[] tope = new int[w];
        for (int x = 0; x < w; x++) {
            tope[x] = -1;
            for (int y = 0; y < h; y++) if ((px[y * row + x] & 0xff) > 140) { tope[x] = y; break; }
        }
        Path nieve = new Path();
        float[] xs = new float[w], ys = new float[w];
        int n = 0;
        for (int x = 1; x <= w; x++) {
            boolean sigue = x < w - 1 && tope[x] >= 0 && Math.abs(tope[x + 1] - tope[x - 1]) <= 2.2f * k;
            if (sigue) {
                xs[n] = 100 + x / k;
                ys[n] = top + tope[x] / k;
                n++;
                continue;
            }
            if (n / k > 6) {
                float largo = n / k;
                nieve.moveTo(xs[0], ys[0]);
                for (int i = 0; i < n; i++) {
                    float u = n == 1 ? 0 : i / (float) (n - 1);
                    float th = (float) ((3 + Math.min(largo, 40) / 8) * Math.pow(Math.sin(Math.PI * u), .6) + .8 * Math.sin(xs[i] * .45));
                    nieve.lineTo(xs[i], ys[i] - Math.max(0, th));
                }
                for (int i = n - 1; i >= 0; i--) nieve.lineTo(xs[i], ys[i] + 1.2f);
                nieve.close();
            }
            n = 0;
        }
        c.drawPath(nieve, fill(0xfffbfdff));
        c.drawPath(nieve, stroke(a(0xcbd8e8, .6f), .8f));
    }

    /** December: a Santa hat worn on the heart's left lobe, its tip falling over the right one with its pompom. */
    private static void gorrito(Canvas c, float hx, float hy) {
        c.save();
        c.translate(hx + 13, hy + 3);
        c.rotate(-16);
        Paint g = fill(0xff000000);
        g.setShader(new LinearGradient(-14, -31, 28, -3, new int[] {0xffd23a35, 0xffa51f26, 0xff6c1016}, new float[] {0, .55f, 1}, Shader.TileMode.CLAMP));
        Path cuerpo = p(-14, -3, -13, -17, -5, -27, 6, -29, 16, -31, 24, -25, 27, -15, 28, -12, 27, -10, 25, -10,
                22, -16, 17, -19, 12, -17, 13, -12, 14, -8, 15, -3);
        cuerpo.close();
        c.drawPath(cuerpo, g);
        c.drawPath(p(-9, -6, -8, -16, -2, -23, 6, -25), stroke(a(0xe8675a, .6f), 1.6f));
        c.drawPath(p(12, -17, 13, -12, 14, -8, 15, -3), stroke(a(0x4e0a10, .55f), 1.4f));
        for (int i = 0; i <= 6; i++) c.drawCircle(-15 + i * 5, 3.6f, 3.1f, fill(0xffe6d8c0));
        Paint piel = fill(0xff000000);
        piel.setShader(new LinearGradient(0, -4.5f, 0, 4, 0xfffff8ec, 0xffdccab0, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(-17.5f, -4.5f, 17.5f, 4), 4.25f, 4.25f, piel);
        c.drawLine(-13, -2.4f, 11, -2.4f, stroke(a(0xfffaf2, .85f), 1.3f));
        Paint pom = fill(0xff000000);
        pom.setShader(radialCaja(20.4f, -16.6f, 11.2f, 11.2f, .38f, .35f, .7f, new int[] {0xfffffaf2, 0xffefe2cc, 0xffcdb999}, new float[] {0, .7f, 1}));
        c.drawCircle(26, -11, 5.6f, pom);
        c.restore();
    }

    /** New Year's: paper streamers unrolling (a looped cycloid, a real streamer's shape). */
    private static void serpentina(Canvas c, float x0, float y0, float largo, float ang, float r0, int color, float ancho) {
        Path s = new Path();
        int n = 260;
        double vueltas = 5.2, co = Math.cos(ang), si = Math.sin(ang);
        for (int i = 0; i <= n; i++) {
            double u = i / (double) n, t = u * vueltas * 2 * Math.PI, r = r0 * (1 - .55 * u), a = largo * u;
            double lx = a - r * Math.sin(t), ly = -r * Math.cos(t) + r0 - 10 * Math.sin(u * Math.PI);
            float x = (float) (x0 + lx * co - ly * si), y = (float) (y0 + lx * si + ly * co);
            if (i == 0) s.moveTo(x, y); else s.lineTo(x, y);
        }
        c.drawPath(s, stroke(color, ancho));
    }

    private static void serpentinas(Canvas c, float hx, float hy) {
        float x = hx + 40, y = hy + 18;
        serpentina(c, x - 6, y - 4, 230, -.32f, 15, ORO, 3.2f);
        serpentina(c, x - 6, y + 6, 190, .2f, 12, 0xfff6dca4, 2.6f);
    }

    private static void confeti(Canvas c, float hx, float hy) {
        float x = hx + 40, y = hy + 18;
        float[][] q = {{80, -78, 20}, {168, -24, -30}, {128, 62, 50}, {230, -70, 10}, {30, -96, -40}, {276, 10, 65}, {210, 92, -15}, {-30, -84, 30}, {330, -40, 25}, {300, 70, -50}};
        for (int i = 0; i < q.length; i++) {
            float px = x + q[i][0], py = y + q[i][1];
            c.save();
            c.rotate(q[i][2], px, py);
            c.drawRoundRect(new RectF(px, py, px + (i % 2 == 1 ? 10 : 6), py + (i % 2 == 1 ? 4 : 6)), 1, 1, fill(a(i % 3 != 0 ? 0xe8b86a : 0xfff1d0, .9f)));
            c.restore();
        }
    }

    /** October: the gold heart becomes a pumpkin, a heart carved in it glowing from inside. */
    private static void calabaza(Canvas c, float hx, float hy) {
        c.save();
        c.translate(hx + 25, hy + 22);
        c.scale(1.14f, 1.14f);
        c.drawPath(p(1, -22, 1, -28, 3, -33, 8, -36), stroke(0xff7e6a34, 5));
        c.drawPath(p(5, -30, 12, -38, 20, -34, 18, -28, 16, -24, 11, -27, 13, -30), stroke(0xffc9a35a, 1.6f));
        float[][] lob = {{-17, 2, 13, 18}, {17, 2, 13, 18}, {-8, 1, 13, 21}, {8, 1, 13, 21}, {0, 0, 11, 22}};
        for (float[] e : lob) {
            float l = e[0] - e[2], t = e[1] - e[3], w = 2 * e[2], h = 2 * e[3];
            Paint g = fill(0xff000000);
            g.setShader(radialCaja(l, t, w, h, .42f, .38f, .75f, new int[] {0xffffb04a, 0xffe0721f, 0xff99400f}, new float[] {0, .6f, 1}));
            c.drawOval(new RectF(l, t, l + w, t + h), g);
        }
        Path ribs = p(-8, -19, -13, -8, -13, 10, -8, 21);
        ribs.addPath(p(8, -19, 13, -8, 13, 10, 8, 21));
        c.drawPath(ribs, stroke(a(0x8d3a0e, .6f), 1.2f));
        Paint luz = fill(0xff000000);
        luz.setShader(new RadialGradient(0, 4, 16, a(0xffd98a, .55f), a(0xffd98a, 0), Shader.TileMode.CLAMP));
        c.drawCircle(0, 4, 16, luz);
        c.save();
        c.translate(-9.2f, -3.5f);
        c.scale(.4f, .4f);
        c.drawPath(CORAZON, fill(0xffffd77a));
        c.drawPath(CORAZON, stroke(0xff6e2a08, 2.5f));
        c.restore();
        c.drawPath(p(-15, -10, -16, -4, -16, 4, -14, 9), stroke(a(0xffc27a, .45f), 1.6f));
        c.restore();
    }

    /** October: a fine cobweb in the corner, behind the greeting, in very faint gold threads. */
    private static void telarana(Canvas c) {
        float ox = -8, oy = -8, R = 330;
        double[] ang = {4, 18, 33, 48, 62, 76, 88};
        float[] radios = {46, 92, 142, 196, 254, 312};
        Path s = new Path();
        for (double g : ang) {
            double a = Math.toRadians(g);
            s.moveTo(ox, oy);
            s.lineTo((float) (ox + R * Math.cos(a)), (float) (oy + R * Math.sin(a)));
        }
        for (int j = 0; j < radios.length; j++) {
            for (int i = 0; i < ang.length - 1; i++) {
                double a = Math.toRadians(ang[i]), b = Math.toRadians(ang[i + 1]), m = (a + b) / 2;
                double rr = radios[j] * (1 + .04 * Math.sin(j * 3 + i)), sag = rr * .86;
                s.moveTo((float) (ox + rr * Math.cos(a)), (float) (oy + rr * Math.sin(a)));
                s.quadTo((float) (ox + sag * Math.cos(m)), (float) (oy + sag * Math.sin(m)), (float) (ox + rr * Math.cos(b)), (float) (oy + rr * Math.sin(b)));
            }
        }
        Paint p = stroke(a(0xe8b86a, .26f), 1.1f);
        p.setStrokeCap(Paint.Cap.BUTT);
        c.drawPath(s, p);
    }

    /** October: a little gold spider, like a brooch, hanging from its thread. */
    private static void arana(Canvas c, float x, float y) {
        c.drawLine(x, 0, x, y - 10, stroke(a(0xe8b86a, .55f), 1));
        c.save();
        c.translate(x, y);
        float[][] patas = {{-7, -9, -13, -12}, {-3, -12, -4, -15}, {1, -13, 5, -16}, {4, -10, 12, -14}};
        Path s = new Path();
        for (int sx = -1; sx <= 1; sx += 2)
            for (int i = 0; i < 4; i++) {
                float y0 = patas[i][0], kx = patas[i][1], ky = patas[i][2];
                s.moveTo(sx * 3, y0 + 2);
                s.quadTo(sx * -kx, y0 + ky * .5f, sx * (14 + i), y0 + 8 + i * 1.5f);
            }
        c.drawPath(s, stroke(ORO, 1.6f));
        c.drawOval(new RectF(-4.5f, -10, 4.5f, -2), fill(ORO));
        c.drawOval(new RectF(-7, -4.5f, 7, 12.5f), fill(ORO));
        c.drawOval(new RectF(-4, -1.5f, 0, 4.5f), fill(a(0xfff1d0, .6f)));
        c.restore();
    }

    /** July: the gold heart in the middle of a pleated red-white-red cockade, with its two ribbons. */
    private static void escarapela(Canvas c, float hx, float hy) {
        c.save();
        c.translate(hx + 23, hy + 21);
        for (int rot : new int[] {18, -18}) {
            c.save();
            c.rotate(rot);
            Path cinta = new Path();
            cinta.moveTo(-9, 18); cinta.lineTo(-11, 70); cinta.lineTo(0, 62); cinta.lineTo(11, 70); cinta.lineTo(9, 18); cinta.close();
            c.drawPath(cinta, fill(0xffc8102e));
            Path franja = new Path();
            franja.moveTo(-3.2f, 18); franja.lineTo(-3.6f, 66); franja.lineTo(3.6f, 66); franja.lineTo(3.2f, 18); franja.close();
            c.drawPath(franja, fill(0xfff6efe4));
            c.restore();
        }
        pliegues(c, 38, 41, 28, 0xffa80d26, 0xffd0142f);
        pliegues(c, 28, 30.5f, 24, 0xffe9e1d4, 0xfffbf6ee);
        pliegues(c, 20, 21.5f, 20, 0xffa80d26, 0xffd0142f);
        corazon(c, -13.8f, -12.2f, .6f, ORO, 0);
        c.restore();
    }

    private static void pliegues(Canvas c, float r1, float r2, int n, int c1, int c2) {
        for (int i = 0; i < n; i++) {
            double a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, m = (a + b) / 2;
            Path w = new Path();
            w.moveTo(0, 0);
            w.lineTo((float) (r1 * Math.cos(a)), (float) (r1 * Math.sin(a)));
            w.lineTo((float) (r2 * Math.cos(m)), (float) (r2 * Math.sin(m)));
            w.lineTo((float) (r1 * Math.cos(b)), (float) (r1 * Math.sin(b)));
            w.close();
            c.drawPath(w, fill(i % 2 == 1 ? c1 : c2));
        }
    }
}

package io.freemytv;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The family photos of the parents' home screen (PapasView). A computer on the home network (papas_photos in
 * config.properties) prepares them: every photo already 1920x1080, ready to show, so the TV never crops, scales or blurs
 * one. This copies them to the app's own storage, and keeps that copy in step with the server's list (new photos come
 * in, removed ones go): the TV keeps showing its copy when that computer is off.
 *
 * The server's lista.json: {"version": "...", "fotos": [{"id", "pie", "fecha", "forma", "tono"}]}, and each photo as <id>.jpg.
 */
final class PapasFotos {
    static final class Foto {
        final String id, pie, fecha;
        final File file;

        Foto(String id, String pie, String fecha, File file) {
            this.id = id;
            this.pie = pie;
            this.fecha = fecha;
            this.file = file;
        }
    }

    interface Listener { void onFotos(); }

    private static final long EVERY = 15 * 60_000L;
    private static final ExecutorService IO = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "papas-fotos");
        t.setPriority(Thread.MIN_PRIORITY);
        return t;
    });
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static PapasFotos instance;

    static synchronized PapasFotos get(Context c) {
        if (instance == null) instance = new PapasFotos(c.getApplicationContext());
        return instance;
    }

    private final File dir;
    private final String server;
    private volatile List<Foto> fotos = Collections.emptyList();
    private Listener listener;
    private long checkedAt;
    private boolean checking;

    private PapasFotos(Context c) {
        dir = new File(c.getFilesDir(), "papas");
        String s = Config.PAPAS_PHOTOS.trim();
        server = s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
        IO.execute(() -> {
            List<Foto> saved = read(local("lista.json"));
            MAIN.post(() -> publish(saved));
        });
    }

    List<Foto> fotos() {
        return fotos;
    }

    /** Only if it is still that one: the other view (home screen or screensaver) may have taken it since. */
    void dropListener(Listener l) {
        if (listener == l) listener = null;
    }

    void setListener(Listener l) {
        listener = l;
    }

    /** At most every 15 min, in the background; the home screen calls it when it comes to the front. */
    void refreshIfStale() {
        if (server.isEmpty() || checking || System.currentTimeMillis() - checkedAt < EVERY) return;
        checking = true;
        IO.execute(() -> {
            List<Foto> fresh = null;
            try {
                fresh = sync();
            } catch (IOException | RuntimeException e) {
                AppLog.w("papas: no photos from " + server + " (" + e.getMessage() + ")");
            }
            List<Foto> done = fresh;
            MAIN.post(() -> {
                checking = false;
                checkedAt = System.currentTimeMillis();
                if (done != null) publish(done);
            });
        });
    }

    private void publish(List<Foto> list) {
        if (sameIds(list, fotos)) {
            fotos = list;   // a new caption keeps the order on screen
            return;
        }
        fotos = list;
        if (listener != null) listener.onFotos();
    }

    private static boolean sameIds(List<Foto> a, List<Foto> b) {
        if (a.size() != b.size()) return false;
        for (int i = 0; i < a.size(); i++) if (!a.get(i).id.equals(b.get(i).id)) return false;
        return true;
    }

    private File local(String name) {
        return new File(dir, name);
    }

    /** The server's list, each photo copied here if it isn't yet; photos no longer listed are deleted. */
    private List<Foto> sync() throws IOException {
        byte[] body = fetch(server + "/lista.json", 1 << 20);
        String text = new String(body, StandardCharsets.UTF_8);
        JSONArray list;
        try {
            list = new JSONObject(text).getJSONArray("fotos");
        } catch (org.json.JSONException e) {
            throw new IOException("lista.json: " + e.getMessage());
        }
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder " + dir);
        Set<String> keep = new HashSet<>();
        keep.add("lista.json");
        for (int i = 0; i < list.length(); i++) {
            String id = list.optJSONObject(i) == null ? "" : list.optJSONObject(i).optString("id");
            if (!id.matches("[0-9a-f]{6,40}")) continue;   // only names this code made: nothing can climb out of the folder
            keep.add(id + ".jpg");
            File f = local(id + ".jpg");
            if (f.length() > 0) continue;
            File tmp = local(id + ".part");
            try (OutputStream out = new FileOutputStream(tmp)) {
                out.write(fetch(server + "/" + id + ".jpg", 8 << 20));
            }
            if (!tmp.renameTo(f)) throw new IOException("rename " + tmp);
        }
        write(local("lista.json"), body);
        File[] here = dir.listFiles();
        if (here != null) for (File f : here) if (!keep.contains(f.getName())) f.delete();
        return read(local("lista.json"));
    }

    /** The saved list, only the photos that are really here. */
    private List<Foto> read(File listFile) {
        List<Foto> out = new ArrayList<>();
        try {
            JSONArray list = new JSONObject(new String(readAll(listFile), StandardCharsets.UTF_8)).getJSONArray("fotos");
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                String id = o.optString("id");
                File f = local(id + ".jpg");
                if (id.matches("[0-9a-f]{6,40}") && f.length() > 0) out.add(new Foto(id, o.optString("pie"), o.optString("fecha"), f));
            }
        } catch (IOException | org.json.JSONException e) {
            if (listFile.exists()) AppLog.w("papas: " + e.getMessage());
        }
        return Collections.unmodifiableList(out);
    }

    private static byte[] fetch(String url, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException(url + ": HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                return readAll(in, max);
            }
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(File f) throws IOException {
        try (InputStream in = new java.io.FileInputStream(f)) {
            return readAll(in, 1 << 20);
        }
    }

    private static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) {
            out.write(buf, 0, n);
            if (out.size() > max) throw new IOException("too big");
        }
        return out.toByteArray();
    }

    private static void write(File f, byte[] data) throws IOException {
        File tmp = new File(f.getPath() + ".part");
        try (OutputStream out = new FileOutputStream(tmp)) {
            out.write(data);
        }
        if (!tmp.renameTo(f)) throw new IOException("rename " + tmp);
    }

    /**
     * The order photos come in: all of them shuffled, then shuffled again (pedido de Tony: siempre al azar, nada fijo al
     * prender). A new round never starts with the photo just shown. On a special day (PapasView.Fiesta) the photos of
     * whoever it's for come first in each round.
     */
    static final class Baraja {
        private final Random random = new Random();
        private final List<Foto> queue = new ArrayList<>();
        private final Set<String> round = new HashSet<>();   // the photos of this round: shown or still to come
        private String last = "";

        Foto next(List<Foto> all, java.util.function.Predicate<Foto> primero) {
            if (all.isEmpty()) return null;
            Set<String> alive = new HashSet<>();
            for (Foto f : all) alive.add(f.id);
            queue.removeIf(f -> !alive.contains(f.id));
            if (queue.isEmpty()) {
                queue.addAll(all);
                Collections.shuffle(queue, random);
                if (queue.size() > 1 && queue.get(0).id.equals(last)) queue.add(queue.remove(0));
                round.clear();
                round.addAll(alive);
            }
            int i = 0;
            if (primero != null) for (int j = 0; j < queue.size(); j++) if (primero.test(queue.get(j))) { i = j; break; }
            Foto f = queue.remove(i);
            last = f.id;
            for (Foto now : all) if (now.id.equals(f.id)) return now;   // with today's caption (Tony renames them)
            return f;
        }

        /** New photos join the round at random places, so they turn up soon without waiting for the next one. */
        void added(List<Foto> all) {
            if (queue.isEmpty()) return;   // the next round takes them all
            for (Foto f : all) if (round.add(f.id)) queue.add(random.nextInt(queue.size() + 1), f);
        }
    }
}

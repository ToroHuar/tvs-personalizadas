package io.freemytv;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Modo Papás: where a show they ask for by voice can be watched, among the apps on this TV. JustWatch knows each
 * title's apps in Peru, with a link that opens the title itself (Netflix's /title/…, Disney+'s page…). Only what
 * their subscriptions include (no rentals), and only the services they pay for (PAGAN), installed here.
 */
final class Donde {
    private Donde() {}

    /** One place to watch it: the app and what opens the title in it. */
    static final class Opcion {
        final String pkg, app;
        final Intent abrir;

        Opcion(String pkg, String app, Intent abrir) {
            this.pkg = pkg;
            this.app = app;
            this.abrir = abrir;
        }
    }

    /** What was found: the title as JustWatch writes it, and where it is (in JustWatch's order). */
    static final class Hallazgo {
        String titulo;
        final List<Opcion> opciones = new ArrayList<>();
    }

    /**
     * JustWatch's name for each service they pay for -> its app on Android TV, and the name they know it by. Tony,
     * 2026-12-10: Netflix and Disney+ (Prime Video and DIRECTV GO are installed but not paid: they'd only ask to
     * subscribe). Free services can join here too (Pluto TV: "plutotv", "tv.pluto.android").
     */
    private static final String[][] PAGAN = {
            {"netflix", "com.netflix.ninja", "Netflix"},
            {"disneyplus", "com.disney.disneyplus", "Disney+"},
    };

    private static final String QUERY = "query S($q:String!){popularTitles(country:PE,first:5,filter:{searchQuery:$q})"
            + "{edges{node{content(country:PE,language:\"es\"){title}"
            + " offers(country:PE,platform:WEB){monetizationType package{technicalName} standardWebURL}}}}}";

    /** Blocking (network): call off the main thread. Null when JustWatch can't be reached. */
    static Hallazgo buscar(Context c, String consulta) {
        JSONArray edges;
        try {
            JSONObject body = new JSONObject().put("query", QUERY).put("variables", new JSONObject().put("q", consulta));
            edges = post(body).getJSONObject("data").getJSONObject("popularTitles").getJSONArray("edges");
        } catch (Exception e) {
            AppLog.w("papas: donde " + e);
            return null;
        }
        Hallazgo h = new Hallazgo();
        PackageManager pm = c.getPackageManager();
        Map<String, Opcion> por = new LinkedHashMap<>();
        String primero = null;
        for (int i = 0; i < edges.length(); i++) {
            JSONObject n = edges.optJSONObject(i) == null ? null : edges.optJSONObject(i).optJSONObject("node");
            if (n == null) continue;
            String titulo = n.optJSONObject("content") == null ? "" : n.optJSONObject("content").optString("title");
            // the best match, and others with the same name (One Piece the anime and One Piece the series)
            if (primero == null) {
                // only if it is what they asked for: "recetas de cocina peruana" isn't a show, JustWatch still answers
                if (!parecido(consulta, titulo)) {
                    AppLog.w("papas: donde \"" + consulta + "\" ≠ \"" + titulo + "\"");
                    return h;
                }
                primero = PapasView.Orden.plano(titulo);
                h.titulo = titulo;
            } else if (!primero.equals(PapasView.Orden.plano(titulo))) continue;
            JSONArray offers = n.optJSONArray("offers");
            for (int j = 0; offers != null && j < offers.length(); j++) {
                JSONObject o = offers.optJSONObject(j);
                if (o == null) continue;
                String tipo = o.optString("monetizationType");
                if (!tipo.equals("FLATRATE") && !tipo.equals("FREE") && !tipo.equals("ADS")) continue;
                String tech = o.optJSONObject("package") == null ? "" : o.optJSONObject("package").optString("technicalName");
                for (String[] a : PAGAN) {
                    if (!a[0].equals(tech) || por.containsKey(a[1])) continue;
                    Intent app = HomeApps.launchIntent(pm, a[1]);
                    if (app == null) continue;   // not on this TV
                    Intent abrir = null;
                    String url = o.optString("standardWebURL");
                    if (!url.isEmpty()) {
                        abrir = new Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(a[1]);
                        if (abrir.resolveActivity(pm) == null) abrir = null;
                    }
                    por.put(a[1], new Opcion(a[1], a[2], abrir != null ? abrir : app));
                }
            }
        }
        h.opciones.addAll(por.values());
        return h;
    }

    /** Most of the words they said are in the title, and most of the title's are in what they said. */
    static boolean parecido(String consulta, String titulo) {
        List<String> q = PapasView.Orden.palabras(PapasView.Orden.plano(consulta));
        List<String> t = PapasView.Orden.palabras(PapasView.Orden.plano(titulo));
        if (q.isEmpty() || t.isEmpty()) return false;
        int enT = 0, enQ = 0;
        for (String w : q) if (t.contains(w)) enT++;
        for (String w : t) if (q.contains(w)) enQ++;
        return enT >= Math.ceil(q.size() * 0.6) && enQ >= Math.ceil(t.size() * 0.6);
    }

    /** Search inside the app itself, when JustWatch doesn't place the title (or can't be reached). */
    static Intent buscarEn(String pkg, String consulta) {
        String q = Uri.encode(consulta);
        if ("com.netflix.ninja".equals(pkg)) {
            return new Intent(Intent.ACTION_VIEW, Uri.parse("nflx://www.netflix.com/search?q=" + q)).setPackage(pkg);
        }
        return new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + q))
                .setPackage("com.google.android.youtube.tv");
    }

    private static JSONObject post(JSONObject body) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL("https://apis.justwatch.com/graphql").openConnection();
        h.setConnectTimeout(6000);
        h.setReadTimeout(8000);
        h.setDoOutput(true);
        h.setRequestMethod("POST");
        h.setRequestProperty("Content-Type", "application/json");
        h.setRequestProperty("User-Agent", "FreeMyTV");
        try (OutputStream out = h.getOutputStream()) {
            out.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
        if (h.getResponseCode() != 200) throw new java.io.IOException("JustWatch " + h.getResponseCode());
        try (InputStream in = h.getInputStream()) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
            return new JSONObject(b.toString("UTF-8"));
        } finally {
            h.disconnect();
        }
    }
}

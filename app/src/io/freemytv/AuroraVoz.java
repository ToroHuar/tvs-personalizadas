package io.freemytv;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Lima, the room: what changes every morning (the weather, the news, his day) is said by the TV's own voice (Google's
 * text to speech, in Spanish), while Aurora's fixed sentences come recorded in her voice (web/sonido/voz). Also the
 * TV's volume, which the alarm raises minute by minute and gives back afterwards. Each sentence ends with a call to
 * the page, done(id, ok), through the activity.
 *
 * The alarm's sentences are made ahead, while she calls him (prepare): the TV's voice takes seconds to start and a moment
 * before each sentence, and she went silent after «ahora te leo» (2026-12-27). One not ready yet is said live.
 */
final class AuroraVoz extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    interface Done {
        void done(int id, boolean ok);
    }

    private final Context app;
    private final Done done;
    private TextToSpeech tts;
    private int state;   // 0 starting, 1 ready, -1 no voice
    private final List<String[]> waiting = new ArrayList<>();
    /** Sentences to make ahead, in the order she says them; `making` is the one under way. */
    private final Set<String> ahead = new LinkedHashSet<>();
    private String making;
    /** A sentence is being said live (not from a file). */
    private boolean live;
    private MediaPlayer player;

    AuroraVoz(Context c, Done done) {
        this.app = c.getApplicationContext();
        this.done = done;
    }

    // MARK: - The TV's voice

    /** Says text (Spanish), then done(id, true); done(id, false) if the TV has no voice. A TV that just woke may not have
     *  its voice ready: after a failed start, the next sentence starts it again. */
    synchronized void say(String text, int id) {
        if (state < 0) close();
        if (tts == null) tts = new TextToSpeech(app, this);
        if (state == 0) {
            waiting.add(new String[]{text, String.valueOf(id)});
            return;
        }
        File f = file(text);
        if (f.length() > 44 && play(f, id)) return;
        if (making != null) tts.stop();   // the live one goes first; the one cut is made again after it
        speak(text, id);
    }

    private File file(String text) {
        return new File(app.getCacheDir(), "voz-" + Integer.toHexString(text.hashCode()) + "-" + text.length() + ".wav");
    }

    /** Makes these sentences ahead, dropping the ones of before that aren't here; an empty list only starts the voice. */
    synchronized void prepare(List<String> sentences) {
        if (state < 0) close();
        ahead.clear();
        ahead.addAll(sentences);
        File[] old = app.getCacheDir().listFiles((dir, name) -> name.startsWith("voz-"));
        if (old != null) for (File f : old) {
            boolean keep = false;
            for (String s : sentences) keep |= file(s).equals(f);
            if (!keep) f.delete();
        }
        if (tts == null) tts = new TextToSpeech(app, this);
        else if (state > 0) make();
    }

    private void make() {
        while (making == null && !ahead.isEmpty()) {
            String s = ahead.iterator().next();
            ahead.remove(s);
            if (file(s).length() > 44) continue;
            making = s;
            // under another name until it is whole
            if (tts.synthesizeToFile(s, new Bundle(), new File(app.getCacheDir(), "voz.part"), "ahead") != TextToSpeech.SUCCESS) making = null;
        }
    }

    /** Whether everything asked for with prepare is done, or the TV has no voice. */
    synchronized boolean made() {
        return state != 0 && making == null && ahead.isEmpty();
    }

    private synchronized void made(boolean ok) {
        String s = making;
        making = null;
        if (s == null) return;
        if (ok) new File(app.getCacheDir(), "voz.part").renameTo(file(s));
        make();
    }

    private boolean play(File f, int id) {
        stopPlayer();
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioAttributes(new AudioAttributes.Builder().setLegacyStreamType(AudioManager.STREAM_MUSIC).build());
            p.setDataSource(f.getPath());
            p.setOnCompletionListener(x -> ended(p, id, true));
            p.setOnErrorListener((x, what, extra) -> {
                f.delete();   // said live on the next try
                ended(p, id, false);
                return true;
            });
            p.prepare();
            p.start();
            player = p;
            return true;
        } catch (IOException | IllegalStateException e) {
            AppLog.w("aurora voz: " + e);
            p.release();
            f.delete();
            return false;
        }
    }

    private void ended(MediaPlayer p, int id, boolean ok) {
        synchronized (this) {
            if (player != p) return;
            stopPlayer();
        }
        done.done(id, ok);
    }

    private void stopPlayer() {
        if (player != null) player.release();
        player = null;
    }

    private void speak(String text, int id) {
        live = true;
        Bundle p = new Bundle();
        p.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        if (tts.speak(text, TextToSpeech.QUEUE_ADD, p, String.valueOf(id)) != TextToSpeech.SUCCESS) done.done(id, false);
    }

    synchronized void quiet() {
        waiting.clear();
        stopPlayer();
        if (live) tts.stop();   // what is made ahead isn't heard: it goes on
        live = false;
    }

    synchronized void close() {
        waiting.clear();
        ahead.clear();
        making = null;
        live = false;
        stopPlayer();
        if (tts != null) tts.shutdown();
        tts = null;
        state = 0;
    }

    @Override
    public synchronized void onInit(int status) {
        if (tts == null) return;
        boolean ok = status == TextToSpeech.SUCCESS;
        if (ok) {
            int lang = tts.setLanguage(new Locale("es", "PE"));
            if (lang < TextToSpeech.LANG_AVAILABLE) lang = tts.setLanguage(new Locale("es", "US"));
            if (lang < TextToSpeech.LANG_AVAILABLE) lang = tts.setLanguage(new Locale("es"));
            ok = lang >= TextToSpeech.LANG_AVAILABLE;
            tts.setOnUtteranceProgressListener(this);
            tts.setSpeechRate(1.05f);
        }
        state = ok ? 1 : -1;
        if (!ok) AppLog.w("aurora voz: the TV has no Spanish voice");
        List<String[]> now = new ArrayList<>(waiting);
        waiting.clear();
        for (String[] w : now) {
            if (ok) speak(w[0], Integer.parseInt(w[1]));
            else done.done(Integer.parseInt(w[1]), false);
        }
        if (ok) make();
    }

    @Override public void onStart(String id) {}

    @Override public void onDone(String id) {
        over(id, true);
    }

    @Override public void onError(String id) {
        over(id, false);
    }

    @Override public void onStop(String id, boolean interrupted) {
        if (id.equals("ahead")) {   // cut by a live sentence: made again after it
            synchronized (this) {
                String s = making;
                making = null;
                if (s != null) again(s);
            }
        } else over(id, false);
    }

    private void again(String s) {
        List<String> rest = new ArrayList<>(ahead);
        ahead.clear();
        ahead.add(s);
        ahead.addAll(rest);
    }

    private void over(String id, boolean ok) {
        if (id.equals("ahead")) {
            made(ok);
            return;
        }
        synchronized (this) {
            live = false;
            if (state > 0) make();
        }
        done.done(Integer.parseInt(id), ok);
    }

    // MARK: - The TV's volume (the media stream, what the TV's own buttons move)

    int volume() {
        AudioManager am = app.getSystemService(AudioManager.class);
        if (am == null) return -1;
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        return max > 0 ? Math.round(am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max) : -1;
    }

    void volume(int pct) {
        AudioManager am = app.getSystemService(AudioManager.class);
        if (am == null) return;
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        try {
            am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(Math.max(0, Math.min(100, pct)) * max / 100f), 0);
        } catch (SecurityException e) {   // Do Not Disturb
            AppLog.w("aurora volumen: " + e.getMessage());
        }
    }

    /** At least pct: raised if it is lower, left alone if it is louder. */
    void atLeast(int pct) {
        AudioManager am = app.getSystemService(AudioManager.class);
        if (am == null) return;
        int step = VolumenMinimo.step(pct, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        try {
            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) < step) am.setStreamVolume(AudioManager.STREAM_MUSIC, step, 0);
        } catch (SecurityException e) {   // Do Not Disturb
            AppLog.w("aurora volumen: " + e.getMessage());
        }
    }

    boolean muted() {
        AudioManager am = app.getSystemService(AudioManager.class);
        return am != null && am.isStreamMute(AudioManager.STREAM_MUSIC);
    }

    void mute(boolean on) {
        AudioManager am = app.getSystemService(AudioManager.class);
        if (am == null) return;
        try {
            am.adjustStreamVolume(AudioManager.STREAM_MUSIC, on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
        } catch (SecurityException e) {   // Do Not Disturb
            AppLog.w("aurora silencio: " + e.getMessage());
        }
    }
}

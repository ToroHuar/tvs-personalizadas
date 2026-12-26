package io.freemytv;

import android.content.Context;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Lima, the room: what changes every morning (the weather, the news, his day) is said by the TV's own voice (Google's
 * text to speech, in Spanish), while Aurora's fixed sentences come recorded in her voice (web/sonido/voz). Also the
 * TV's volume, which the alarm raises minute by minute and gives back afterwards. Each sentence ends with a call to
 * the page, done(id, ok), through the activity.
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
        speak(text, id);
    }

    private void speak(String text, int id) {
        Bundle p = new Bundle();
        p.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        if (tts.speak(text, TextToSpeech.QUEUE_ADD, p, String.valueOf(id)) != TextToSpeech.SUCCESS) done.done(id, false);
    }

    synchronized void quiet() {
        waiting.clear();
        if (tts != null && state > 0) tts.stop();
    }

    synchronized void close() {
        waiting.clear();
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
            tts.setSpeechRate(0.95f);
        }
        state = ok ? 1 : -1;
        if (!ok) AppLog.w("aurora voz: the TV has no Spanish voice");
        List<String[]> now = new ArrayList<>(waiting);
        waiting.clear();
        for (String[] w : now) {
            if (ok) speak(w[0], Integer.parseInt(w[1]));
            else done.done(Integer.parseInt(w[1]), false);
        }
    }

    @Override public void onStart(String id) {}

    @Override public void onDone(String id) {
        done.done(Integer.parseInt(id), true);
    }

    @Override public void onError(String id) {
        done.done(Integer.parseInt(id), false);
    }

    @Override public void onStop(String id, boolean interrupted) {
        done.done(Integer.parseInt(id), false);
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

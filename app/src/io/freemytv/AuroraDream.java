package io.freemytv;

import android.service.dreams.DreamService;
import android.webkit.WebView;

/**
 * Lima, the room: the TV's screensaver in a home_style=aurora build. Aurora's own page, opened straight on her panels
 * in big (web/aurora.js, «Standing still»). The system decides when it starts (minutes idle in another app; Aurora
 * herself keeps the screen on and does the same inside her page) and when the TV sleeps. Any key ends it.
 */
public class AuroraDream extends DreamService {
    private WebView web;

    @Override public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(false);
        setFullscreen(true);
        setScreenBright(true);
        web = AuroraActivity.page(this);
        web.resumeTimers();   // one switch for the whole process: AuroraActivity stops them when it is covered
        setContentView(web);
        web.loadUrl(AuroraActivity.PAGE + "?reposo=ya");
    }

    @Override public void onDetachedFromWindow() {
        if (web != null) web.destroy();
        web = null;
        super.onDetachedFromWindow();
    }
}

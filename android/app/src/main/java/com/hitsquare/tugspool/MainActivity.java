package com.hitsquare.tugspool;

import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.util.Log;
import android.os.Bundle;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Keep the screen on while the game is in front (owner, 2026-12-17). Android drops the flag by
        // itself when the app goes to the background, so the phone still sleeps normally outside the game.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        lockTextSize();
        levelPlayDebugLogs();
        preferSixtyHz();
    }

    /**
     * Draw the game's text at its designed size whatever the phone's "Font size" setting is. Android's
     * WebView multiplies every font size by that setting (a Redmi at the largest size: x1.4) while the
     * buttons keep their size, so labels ran out of them and over each other. The UI already scales with
     * the screen (viewport.js --ui). 100 is what a phone on the default font size uses, so nothing
     * changes there. A font change while the app is open recreates the activity, so once is enough.
     */
    private void lockTextSize() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) webView.getSettings().setTextZoom(100);
    }

    /**
     * AD DEBUG (2026-12-10): LevelPlay (ironSource) verbose logcat, debuggable builds only (a release
     * build never turns it on). Through reflection, so the app module needs no LevelPlay dependency and
     * nothing breaks with another ad network. Logcat: filter on "LevelPlay", "ironSource" or "TugAds".
     */
    private void levelPlayDebugLogs() {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
        try {
            Class.forName("com.unity3d.mediation.LevelPlay")
                .getMethod("setAdaptersDebug", boolean.class).invoke(null, true);
            Log.i("TugAds", "LevelPlay adapters debug ON");
        } catch (Throwable t) {
            Log.w("TugAds", "LevelPlay debug not set: " + t);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        preferSixtyHz(); // some phones reset the display mode when the app comes back
    }

    /**
     * Run the game at a steady 60 Hz on 90 / 120 Hz phones (Android's own default for games since
     * Android 15: "constantly running at 120Hz can lead to excessive heat generation and rapid battery
     * drain"). The game draws at most 60 fps, but at 120 Hz the page's CSS animations ran at 120, so the
     * GPU blended every layer twice as often (home screen measured at up to 100% GPU) and frames were
     * uneven. Picks the display's own 60 Hz mode at the same resolution; phones without one keep their
     * normal mode. Never fails the app.
     */
    private void preferSixtyHz() {
        try {
            Window window = getWindow();
            WindowManager.LayoutParams lp = window.getAttributes();
            Display display = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? getDisplay() : getWindowManager().getDefaultDisplay();
            if (display != null) {
                Display.Mode current = display.getMode();
                for (Display.Mode m : display.getSupportedModes()) {
                    if (m.getPhysicalWidth() != current.getPhysicalWidth() || m.getPhysicalHeight() != current.getPhysicalHeight()) continue;
                    float hz = m.getRefreshRate();
                    if (hz >= 59f && hz <= 61f) {
                        lp.preferredDisplayModeId = m.getModeId();
                        break;
                    }
                }
            }
            lp.preferredRefreshRate = 60f;
            window.setAttributes(lp);
        } catch (Throwable ignored) {
            // keep the phone's default refresh rate
        }
    }
}

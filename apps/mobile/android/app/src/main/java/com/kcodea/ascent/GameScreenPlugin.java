package com.kcodea.ascent;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * WHILE A GAME IS ON (R-MOBILE-PLAYING-01), the Android twin of GameScreenPlugin in CapacitorView.swift: the screen does
 * not dim or lock. Android does not let an app hold back its swipe home, so the two-swipe exit is iPhone only.
 */
@CapacitorPlugin(name = "GameScreen")
public class GameScreenPlugin extends Plugin {

    @PluginMethod
    public void setPlaying(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("playing", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }
}

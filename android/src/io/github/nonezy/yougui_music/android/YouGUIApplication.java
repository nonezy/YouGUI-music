package io.github.nonezy.yougui_music.android;

import android.app.Application;

public final class YouGUIApplication extends Application {
    Diagnostics diagnostics;

    @Override
    public void onCreate() {
        super.onCreate();
        diagnostics = new Diagnostics(this);
        diagnostics.installCrashHandler();
        diagnostics.record("process.start");
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        diagnostics.record("process.trim_memory", Integer.toString(level));
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        diagnostics.record("process.low_memory");
    }
}

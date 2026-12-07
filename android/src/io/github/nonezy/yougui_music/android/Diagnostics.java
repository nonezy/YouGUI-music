package io.github.nonezy.yougui_music.android;

import android.content.Context;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Log;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

final class Diagnostics {
    private static final long FILE_LIMIT = 128 * 1024;
    private static final int BUFFER_LIMIT = 256;
    private final Context context;
    private final File current;
    private final File previous;
    private final AtomicInteger dropped = new AtomicInteger();
    private final ThreadPoolExecutor writer = new ThreadPoolExecutor(1, 1, 0,
        TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(BUFFER_LIMIT));
    private String lastEvent;
    private String lastDetail;
    private long lastTime;

    Diagnostics(Context context) {
        this.context = context.getApplicationContext();
        current = new File(this.context.getFilesDir(), "diagnostics.jsonl");
        previous = new File(this.context.getFilesDir(), "diagnostics.previous.jsonl");
    }

    void record(String event) {
        record(event, "");
    }

    void record(String event, String detail) {
        long time = System.currentTimeMillis();
        long elapsed = SystemClock.elapsedRealtime();
        try {
            writer.execute(() -> {
                int skipped = dropped.getAndSet(0);
                if (skipped > 0) append(time, elapsed, "log.dropped", Integer.toString(skipped));
                append(time, elapsed, event, detail);
            });
        } catch (RejectedExecutionException error) {
            dropped.incrementAndGet();
        }
    }

    void installCrashHandler() {
        Thread.UncaughtExceptionHandler original = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            append(System.currentTimeMillis(), SystemClock.elapsedRealtime(), "process.uncaught",
                safeToken(error.getClass().getName()));
            if (original != null) original.uncaughtException(thread, error);
            else android.os.Process.killProcess(android.os.Process.myPid());
        });
    }

    private synchronized void append(long time, long elapsed, String event, String detail) {
        if (event.equals(lastEvent) && detail.equals(lastDetail) && elapsed - lastTime < 1000) return;
        try {
            JSONObject entry = new JSONObject().put("time_ms", time).put("elapsed_ms", elapsed)
                .put("event", event);
            if (!detail.isEmpty()) entry.put("detail", detail);
            byte[] line = (entry + "\n").getBytes(StandardCharsets.UTF_8);
            if (current.length() + line.length > FILE_LIMIT) {
                if (previous.exists() && !previous.delete()) throw new IOException("rotate delete");
                if (!current.renameTo(previous)) throw new IOException("rotate move");
            }
            try (FileOutputStream stream = new FileOutputStream(current, true)) {
                stream.write(line);
            }
            lastEvent = event;
            lastDetail = detail;
            lastTime = elapsed;
        } catch (IOException | JSONException error) {
            Log.w("YouGUI", "Diagnostic write failed");
        }
    }

    void export(Uri destination, Runnable completed, Runnable failed) {
        // Queue the export after pending events. The UI can retry if the writer is saturated.
        try {
            writer.execute(() -> {
                try (OutputStream output = context.getContentResolver().openOutputStream(destination, "wt")) {
                    if (output == null) throw new IOException("Missing export stream");
                    copy(previous, output);
                    copy(current, output);
                    completed.run();
                } catch (IOException | SecurityException error) {
                    failed.run();
                }
            });
        } catch (RejectedExecutionException error) {
            failed.run();
        }
    }

    private synchronized void copy(File file, OutputStream output) throws IOException {
        if (!file.isFile()) return;
        try (FileInputStream input = new FileInputStream(file)) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        }
    }

    static String safeToken(String value) {
        if (value == null) return "unknown";
        String safe = value.replaceAll("[^a-zA-Z0-9._ +()-]", "_");
        return safe.substring(0, Math.min(safe.length(), 96));
    }
}

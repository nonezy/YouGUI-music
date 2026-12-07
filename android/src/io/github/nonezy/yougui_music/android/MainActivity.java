package io.github.nonezy.yougui_music.android;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.ApplicationExitInfo;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebViewRenderProcess;
import android.webkit.WebViewRenderProcessClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URISyntaxException;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;

public final class MainActivity extends Activity {
    private static final String MUSIC_HOST = "music.youtube.com";
    private static final String MUSIC_URL = "https://" + MUSIC_HOST + "/";
    private static final String GOOGLE_ACCOUNTS = "accounts.google.com";
    private static final String GOOGLE_PROFILE = "myaccount.google.com";
    private static final String GOOGLE_DEVICE_SIGN_IN = "gds.google.com";
    private static final String GOOGLE_HISTORY = "myactivity.google.com";
    private static final int EXPORT_REQUEST = 701;
    private static final int BACKGROUND = Color.rgb(16, 13, 23);
    private static final Set<String> JS_EVENTS = new HashSet<>(Arrays.asList(
        "violet_started", "violet_mounted", "violet_mount_missing", "violet_mount_error",
        "view_violet", "view_youtube", "queue_open", "queue_closed", "tap_account",
        "tap_sign_in", "tap_library", "tap_play_pause", "tap_previous", "tap_next",
        "tap_shuffle", "tap_repeat", "tap_queue", "tap_queue_track", "tap_miniplayer",
        "tap_show_youtube", "tap_return", "tap_lyrics", "tap_history", "tap_history_settings",
        "submit_search", "change_seek", "account_sign_in_link", "account_avatar",
        "account_control_missing", "js_error", "js_unhandled_rejection", "media_load",
        "media_playing", "media_pause", "media_waiting", "media_stalled", "media_ended",
        "media_error_aborted", "media_error_network", "media_error_decode", "media_error_src",
        "media_error", "network_online", "network_offline", "page_visible", "page_hidden",
        "page_long_task", "media_buffering_10s", "media_buffering_30s", "route_home",
        "route_search", "route_library", "route_history", "route_player", "route_other",
        "page_long_task_playback", "tap_delay_100ms", "tap_delay_500ms",
        "transport_site_button", "transport_missing", "transport_pause_request",
        "transport_play_request", "transport_play_denied", "transport_play_interrupted",
        "transport_play_failed", "transport_track_changed", "transport_repeat_changed",
        "transport_shuffle_changed", "transport_skip_player", "transport_skip_player_error",
        "transport_skip_site_button"));
    private static final String DRAIN_SCRIPT = "(function () {"
        + "if (location.origin !== 'https://music.youtube.com' || window.top !== window) return [];"
        + "return window.YouGUIDiagnostics?.drain() || []; })()";
    private static final String BACK_SCRIPT = "(function () {"
        + "if (location.origin !== 'https://music.youtube.com') return false;"
        + "const root = document.getElementById('yougui-music')?.shadowRoot;"
        + "for (const selector of ['.return-dock:not([inert]) .return-button',"
        + "'.audio-settings[open] .audio-close', '.account-button[aria-expanded=true]',"
        + "'.queue-toggle[aria-expanded=true]', '.mini-button[aria-pressed=true]']) {"
        + "const button = root?.querySelector(selector);"
        + "if (button?.getClientRects().length) { button.click(); return true; }"
        + "} return false; })()";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            lastHeartbeat = SystemClock.uptimeMillis();
            drainPageEvents();
            mainHandler.postDelayed(this, 1000);
        }
    };
    private final ConnectivityManager.NetworkCallback networkCallback = new ConnectivityManager.NetworkCallback() {
        @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
            diagnostics.record("network.capabilities", networkSummary(caps));
        }

        @Override public void onLost(Network network) {
            diagnostics.record("network.lost");
        }
    };
    private volatile long lastHeartbeat;
    private volatile boolean foreground;
    private boolean networkRegistered;
    private boolean stallReported;
    private boolean drainPending;
    private Diagnostics diagnostics;
    private String violet;
    private LinearLayout content;
    private WebView web;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        diagnostics = ((YouGUIApplication) getApplication()).diagnostics;
        reportEnvironment();
        violet = readViolet();

        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setBackgroundColor(BACKGROUND);
        LinearLayout tools = new LinearLayout(this);
        tools.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        Button button = new Button(this, null, android.R.attr.borderlessButtonStyle);
        button.setText("Диагностика");
        button.setAllCaps(false);
        button.setOnClickListener(v -> showDiagnostics());
        tools.addView(button);
        content.addView(tools);
        setContentView(content);

        createWebView();
        // Chromium navigation state can exceed Android's Activity transaction size.
        // Each new Activity opens the home page using the existing cookie store.
        web.loadUrl(MUSIC_URL);
        watchdog.scheduleWithFixedDelay(this::checkHeartbeat, 2, 2, TimeUnit.SECONDS);
    }

    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        content.addView(web, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // Keep site links with target="_blank" in this profile, then apply the same navigation rules.
        settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                if (web != null && isMusicPage(web.getUrl())
                        && message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    diagnostics.record("web.console_error", consoleCategory(message.message()));
                }
                // Do not forward remote console messages to the system log.
                return true;
            }
        });
        web.setWebViewRenderProcessClient(new WebViewRenderProcessClient() {
            @Override
            public void onRenderProcessUnresponsive(WebView view, WebViewRenderProcess renderer) {
                diagnostics.record("web.renderer_unresponsive", site(view.getUrl()));
            }

            @Override
            public void onRenderProcessResponsive(WebView view, WebViewRenderProcess renderer) {
                diagnostics.record("web.renderer_responsive", site(view.getUrl()));
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if (inWebView(url)) {
                    if (isHost(url, GOOGLE_PROFILE)) diagnostics.record("nav.google_profile");
                    return false;
                }

                String context = site(view.getUrl()) + "->" + navigationTarget(url)
                    + " redirect=" + request.isRedirect() + " gesture=" + request.hasGesture();
                if ("intent".equals(url.getScheme())) {
                    Uri fallback = webFallback(url);
                    if (fallback != null) {
                        diagnostics.record("nav.web_fallback", context + " to=" + site(fallback.toString()));
                        view.loadUrl(fallback.toString());
                        return true;
                    }
                }
                boolean external = "https".equals(url.getScheme()) && request.hasGesture();
                diagnostics.record(external ? "nav.external" : "nav.blocked", context);
                if (external) openInBrowser(url);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                diagnostics.record("nav.start", site(url));
                drainPending = false;
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                diagnostics.record("nav.visible", site(url));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                diagnostics.record("nav.finish", site(url));
                if (isMusicPage(url)) {
                    diagnostics.record("violet.inject");
                    view.evaluateJavascript(violet, null);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                diagnostics.record("web.load_error",
                    requestScope(request) + " code=" + error.getErrorCode());
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                diagnostics.record("web.http_error",
                    requestScope(request) + " status=" + error.getStatusCode());
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                diagnostics.record("web.tls_error", site(error.getUrl()) + " code=" + error.getPrimaryError());
                handler.cancel();
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                diagnostics.record("web.renderer_exit", "crash=" + detail.didCrash()
                    + " priority=" + detail.rendererPriorityAtExit());
                content.removeView(view);
                view.destroy();
                web = null;
                drainPending = false;
                new AlertDialog.Builder(MainActivity.this)
                    .setMessage("Веб-плеер остановился.")
                    .setPositiveButton("Открыть заново", (dialog, button) -> {
                        createWebView();
                        web.loadUrl(MUSIC_URL);
                    })
                    .setNegativeButton("Закрыть", null)
                    .show();
                return true;
            }
        });
    }

    private void reportEnvironment() {
        PackageInfo webView = WebView.getCurrentWebViewPackage();
        Configuration config = getResources().getConfiguration();
        diagnostics.record("environment", "sdk=" + Build.VERSION.SDK_INT
            + " device=" + Diagnostics.safeToken(Build.MANUFACTURER + " " + Build.MODEL)
            + " webview=" + (webView == null ? "missing" : Diagnostics.safeToken(webView.versionName))
            + " release=0.3.0-android-exp.6");
        recordDisplay(config);
        if (Build.VERSION.SDK_INT >= 30) {
            ActivityManager manager = getSystemService(ActivityManager.class);
            long previous = getPreferences(MODE_PRIVATE).getLong("last_exit_ms", 0);
            for (ApplicationExitInfo exit : manager.getHistoricalProcessExitReasons(null, 0, 1)) {
                if (exit.getTimestamp() <= previous) continue;
                diagnostics.record("process.previous_exit", "reason=" + exit.getReason()
                    + " status=" + exit.getStatus() + " at_ms=" + exit.getTimestamp());
                getPreferences(MODE_PRIVATE).edit().putLong("last_exit_ms", exit.getTimestamp()).apply();
            }
        }
    }

    private void recordDisplay(Configuration config) {
        diagnostics.record("display", "width_dp=" + config.screenWidthDp +
            " height_dp=" + config.screenHeightDp + " density_dpi=" + config.densityDpi
            + " orientation=" + config.orientation + " font_scale=" + config.fontScale);
    }

    private static String networkSummary(NetworkCapabilities caps) {
        String transport = caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ? "vpn"
            : caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "wifi"
            : caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "cellular"
            : caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ? "ethernet" : "other";
        return transport + " validated=" + caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            + " captive_portal=" + caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL);
    }

    private void checkHeartbeat() {
        boolean stalled = foreground && SystemClock.uptimeMillis() - lastHeartbeat > 5000;
        if (stalled && !stallReported) diagnostics.record("ui.main_thread_stalled");
        else if (!stalled && stallReported && foreground) diagnostics.record("ui.main_thread_recovered");
        stallReported = stalled;
    }

    private void drainPageEvents() {
        WebView view = web;
        if (drainPending || view == null || !isMusicPage(view.getUrl())) return;
        drainPending = true;
        view.evaluateJavascript(DRAIN_SCRIPT, response -> {
            drainPending = false;
            if (response == null || response.length() > 8192) return;
            try {
                JSONArray events = new JSONArray(response);
                for (int i = 0; i < Math.min(events.length(), 128); i++) {
                    Object event = events.opt(i);
                    if (event instanceof String && JS_EVENTS.contains(event)) {
                        diagnostics.record("js." + event);
                    }
                }
            } catch (JSONException ignored) {
                // A navigation can replace the document before the evaluation completes.
            }
        });
    }

    private void showDiagnostics() {
        drainPageEvents();
        diagnostics.record("ui.diagnostics_open");
        new AlertDialog.Builder(this)
            .setTitle("Диагностика")
            .setMessage("Журнал хранится на телефоне. В отчёте есть модель телефона, версии Android и WebView, состояние сети и коды событий. Сохраните отчёт после сбоя, чтобы переслать его разработчику.")
            .setPositiveButton("Сохранить отчёт", (dialog, button) -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TITLE, "yougui-diagnostics-" + new SimpleDateFormat(
                        "yyyyMMdd-HHmmss", Locale.ROOT).format(new Date()) + ".txt");
                try {
                    startActivityForResult(intent, EXPORT_REQUEST);
                } catch (ActivityNotFoundException error) {
                    diagnostics.record("log.export_picker_missing");
                    toast("Не удалось открыть приложение для сохранения файлов");
                }
            })
            .setNegativeButton("Закрыть", null)
            .show();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent intent) {
        super.onActivityResult(requestCode, resultCode, intent);
        if (requestCode != EXPORT_REQUEST || resultCode != RESULT_OK || intent == null
                || intent.getData() == null) return;
        diagnostics.record("log.export");
        diagnostics.export(intent.getData(),
            () -> runOnUiThread(() -> toast("Отчёт сохранён")),
            () -> runOnUiThread(() -> toast("Не удалось сохранить отчёт")));
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private static String consoleCategory(String message) {
        if (message.contains("TrustedHTML") || message.contains("Trusted Types")) return "trusted_types";
        if (message.contains("Content Security Policy")) return "content_security_policy";
        if (message.contains("ERR_")) return "resource_load";
        if (message.contains("TypeError")) return "type_error";
        if (message.contains("ReferenceError")) return "reference_error";
        if (message.contains("SyntaxError")) return "syntax_error";
        return "other";
    }

    private static String requestScope(WebResourceRequest request) {
        return (request.isForMainFrame() ? "main " : "sub ") + site(request.getUrl().toString());
    }

    private static String navigationTarget(Uri url) {
        String category = site(url.toString());
        String host = url.getHost();
        if ("other".equals(category) && host != null
                && host.matches("[a-zA-Z0-9.-]{1,96}") && (host.endsWith(".google.com")
                    || host.endsWith(".youtube.com") || host.equals("google.com"))) {
            return "first_party_host=" + host;
        }
        return category;
    }

    private static String site(String url) {
        if (url == null) return "unknown";
        Uri parsed = Uri.parse(url);
        if (isHost(parsed, MUSIC_HOST)) return "music";
        if (isHost(parsed, GOOGLE_ACCOUNTS)) return "google_accounts";
        if (isHost(parsed, GOOGLE_HISTORY)) return "google_history";
        if (isHost(parsed, GOOGLE_PROFILE)) return "google_profile";
        if (isHost(parsed, GOOGLE_DEVICE_SIGN_IN)) {
            return "/web/homeaddress".equals(parsed.getPath())
                ? "google_home_address_prompt" : "google_device_sign_in";
        }
        if (isHost(parsed, "accounts.youtube.com")) return "youtube_accounts";
        if (isYouTubeWeb(parsed)) return "youtube_web";
        String scheme = parsed.getScheme();
        if ("intent".equals(scheme)) return "android_intent";
        if ("vnd.youtube".equals(scheme) || "vnd.youtube.music".equals(scheme)) return "youtube_app_link";
        if (!"https".equals(scheme)) return "other_scheme";
        String host = parsed.getHost();
        if (host != null && host.endsWith(".googlevideo.com")) return "media_cdn";
        if (host != null && (host.endsWith(".ytimg.com") || host.endsWith(".ggpht.com")
            || host.endsWith(".googleusercontent.com"))) return "artwork_cdn";
        return "other";
    }

    private static boolean isYouTubeWeb(Uri url) {
        return isHost(url, "youtube.com") || isHost(url, "www.youtube.com")
            || isHost(url, "m.youtube.com");
    }

    private static boolean inWebView(Uri url) {
        return isHost(url, MUSIC_HOST) || isHost(url, GOOGLE_ACCOUNTS) || isHost(url, GOOGLE_HISTORY)
            || isHost(url, GOOGLE_PROFILE) || isHost(url, GOOGLE_DEVICE_SIGN_IN)
            || isHost(url, "accounts.youtube.com") || isYouTubeWeb(url);
    }

    private static Uri webFallback(Uri intentUri) {
        try {
            // Use only the fallback supplied for browsers, never the native intent or its extras.
            String fallback = Intent.parseUri(intentUri.toString(), Intent.URI_INTENT_SCHEME)
                .getStringExtra("browser_fallback_url");
            if (fallback != null) {
                Uri url = Uri.parse(fallback);
                if (inWebView(url)) return url;
            }
        } catch (URISyntaxException ignored) {
            // An unrecognized intent URL remains blocked.
        }
        return null;
    }

    private static boolean isMusicPage(String url) {
        return url != null && isHost(Uri.parse(url), MUSIC_HOST);
    }

    private static boolean isHost(Uri url, String host) {
        return "https".equals(url.getScheme()) && host.equals(url.getHost())
            && url.getUserInfo() == null && (url.getPort() == -1 || url.getPort() == 443);
    }

    private void openInBrowser(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
            diagnostics.record("nav.external_unavailable");
            toast("Браузер недоступен");
        }
    }

    private String readViolet() {
        try (InputStream input = getAssets().open("violet.js");
                ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toString("UTF-8");
        } catch (IOException error) {
            throw new IllegalStateException("Missing packaged Violet assets", error);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        recordDisplay(config);
    }

    @Override
    protected void onStart() {
        super.onStart();
        diagnostics.record("activity.start");
        ConnectivityManager manager = getSystemService(ConnectivityManager.class);
        try {
            manager.registerDefaultNetworkCallback(networkCallback);
            networkRegistered = true;
            if (manager.getActiveNetwork() == null) diagnostics.record("network.offline");
        } catch (RuntimeException error) {
            diagnostics.record("network.monitor_unavailable", Diagnostics.safeToken(error.getClass().getName()));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        diagnostics.record("activity.resume");
        lastHeartbeat = SystemClock.uptimeMillis();
        foreground = true;
        mainHandler.post(tick);
    }

    @Override
    protected void onPause() {
        foreground = false;
        mainHandler.removeCallbacks(tick);
        drainPageEvents();
        diagnostics.record("activity.pause");
        super.onPause();
    }

    @Override
    protected void onStop() {
        if (networkRegistered) {
            getSystemService(ConnectivityManager.class).unregisterNetworkCallback(networkCallback);
            networkRegistered = false;
        }
        CookieManager.getInstance().flush();
        diagnostics.record("activity.stop");
        super.onStop();
    }

    @Override
    public void onBackPressed() {
        if (web != null && isMusicPage(web.getUrl())) {
            web.evaluateJavascript(BACK_SCRIPT, handled -> {
                if (!"true".equals(handled)) backInWebView();
            });
        } else {
            backInWebView();
        }
    }

    private void backInWebView() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        watchdog.shutdownNow();
        if (web != null) {
            content.removeView(web);
            web.destroy();
            web = null;
        }
        diagnostics.record("activity.destroy");
        super.onDestroy();
    }
}

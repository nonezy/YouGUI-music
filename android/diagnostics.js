(() => {
  "use strict";

  const actions = {
    "account-button": "tap_account",
    "open-account": "tap_sign_in",
    "library-link": "tap_library",
    play: "tap_play_pause",
    "skip-back": "tap_previous",
    "skip-forward": "tap_next",
    shuffle: "tap_shuffle",
    repeat: "tap_repeat",
    "queue-toggle": "tap_queue",
    "queue-close": "tap_queue",
    "queue-track": "tap_queue_track",
    "mini-button": "tap_miniplayer",
    "original-button": "tap_show_youtube",
    "return-button": "tap_return",
    "lyrics-jump": "tap_lyrics",
    "history-link": "tap_history",
    "history-settings": "tap_history_settings",
  };
  const mediaEvents = {
    loadstart: "media_load",
    playing: "media_playing",
    pause: "media_pause",
    waiting: "media_waiting",
    stalled: "media_stalled",
    ended: "media_ended",
  };
  const mediaErrors = [
    "media_error",
    "media_error_aborted",
    "media_error_network",
    "media_error_decode",
    "media_error_src",
  ];
  const allowed = new Set([
    "violet_started", "violet_mounted", "violet_mount_missing", "violet_mount_error",
    "view_violet", "view_youtube", "queue_open", "queue_closed",
    "account_sign_in_link", "account_avatar", "account_control_missing",
    "submit_search", "change_seek", "js_error", "js_unhandled_rejection",
    "network_online", "network_offline", "page_visible", "page_hidden", "page_long_task",
    "media_buffering_10s", "media_buffering_30s", "page_long_task_playback",
    "tap_delay_100ms", "tap_delay_500ms", "transport_site_button", "transport_missing",
    "transport_pause_request", "transport_play_request", "transport_play_denied",
    "transport_play_interrupted", "transport_play_failed",
    "transport_track_changed", "transport_repeat_changed", "transport_shuffle_changed",
    "transport_skip_player", "transport_skip_player_error", "transport_skip_site_button",
    "route_home", "route_search", "route_library", "route_history", "route_player", "route_other",
    ...Object.values(actions), ...Object.values(mediaEvents), ...mediaErrors,
  ]);
  const limit = 128;
  const events = [];
  let lastCode;
  let bufferingMedia;
  let bufferingTimers = [];
  let previousRoute;

  function record(code) {
    if (!allowed.has(code) || code === lastCode) return;
    if (events.length === limit) events.shift();
    events.push(code);
    lastCode = code;
  }

  function observe(root) {
    root.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      const button = event.target.closest("button, a");
      if (!button) return;
      for (const [className, code] of Object.entries(actions)) {
        if (!button.classList.contains(className)) continue;
        record(code);
        break;
      }
    }, true);
    root.addEventListener("submit", (event) => {
      if (event.isTrusted && event.target.matches("form.search")) record("submit_search");
    }, true);
    root.addEventListener("change", (event) => {
      if (event.isTrusted && event.target.matches("input.seek")) record("change_seek");
    }, true);
  }

  function cancelBuffering() {
    for (const timer of bufferingTimers) clearTimeout(timer);
    bufferingTimers = [];
    bufferingMedia = null;
  }

  function trackBuffering(media) {
    if (bufferingMedia === media || media.paused) return;
    cancelBuffering();
    bufferingMedia = media;
    const position = media.currentTime;
    bufferingTimers = [10, 30].map((seconds) => setTimeout(() => {
      if (media.isConnected && !media.paused && Math.abs(media.currentTime - position) < 0.25) {
        record("media_buffering_" + seconds + "s");
      }
    }, seconds * 1000));
  }

  function recordMedia(event) {
    const media = event.target;
    if (!(media instanceof HTMLMediaElement) || !media.closest("ytmusic-player #movie_player")) return;
    if (event.type === "waiting" || event.type === "stalled") trackBuffering(media);
    else if (bufferingMedia === media) cancelBuffering();
    if (event.type === "error") {
      record(mediaErrors[media.error?.code] ?? "media_error");
    } else {
      record(mediaEvents[event.type]);
    }
  }

  for (const event of [...Object.keys(mediaEvents), "error"]) {
    document.addEventListener(event, recordMedia, true);
  }
  window.addEventListener("error", (event) => {
    if (event instanceof ErrorEvent) record("js_error");
  });
  window.addEventListener("unhandledrejection", () => record("js_unhandled_rejection"));

  function recordNetwork() {
    record(navigator.onLine ? "network_online" : "network_offline");
  }

  function recordVisibility() {
    record(document.visibilityState === "visible" ? "page_visible" : "page_hidden");
  }

  function recordRoute() {
    const path = location.pathname;
    const route = path === "/" ? "route_home"
      : path === "/search" ? "route_search"
      : path === "/library" || path.startsWith("/library/") ? "route_library"
      : path === "/history" ? "route_history"
      : path === "/watch" ? "route_player" : "route_other";
    if (route === previousRoute) return;
    previousRoute = route;
    record(route);
  }

  document.addEventListener("yt-navigate-finish", recordRoute);
  window.addEventListener("popstate", recordRoute);
  window.addEventListener("online", recordNetwork);
  window.addEventListener("offline", recordNetwork);
  document.addEventListener("visibilitychange", recordVisibility);
  record("violet_started");
  recordNetwork();
  recordVisibility();
  recordRoute();

  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
    let lastLongTask = -10000;
    new PerformanceObserver((entries) => {
      const now = performance.now();
      if (now - lastLongTask < 10000 || !entries.getEntries().some((entry) => entry.duration >= 200)) return;
      lastLongTask = now;
      const media = document.querySelector("ytmusic-player #movie_player video.html5-main-video");
      record(media && !media.paused && !media.ended ? "page_long_task_playback" : "page_long_task");
    }).observe({ type: "longtask" });
  }

  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes("event")) {
    let lastTapDelay = -5000;
    new PerformanceObserver((entries) => {
      const now = performance.now();
      if (now - lastTapDelay < 5000) return;
      const delays = entries.getEntries().filter((entry) => entry.name === "click")
        .map((entry) => entry.duration);
      const longest = Math.max(0, ...delays);
      if (longest < 100) return;
      lastTapDelay = now;
      record(longest >= 500 ? "tap_delay_500ms" : "tap_delay_100ms");
    }).observe({ type: "event", durationThreshold: 100 });
  }

  Object.defineProperty(globalThis, "YouGUIDiagnostics", {
    value: Object.freeze({
      record,
      observe,
      drain: () => {
        recordRoute();
        return events.splice(0);
      },
    }),
  });
})();

(() => {
  "use strict";

  const ANDROID = Boolean(globalThis.YouGUIAndroid);
  const BAR = "ytmusic-player-bar";
  const BAR_ATTRIBUTES = ["active", "aria-disabled", "disabled", "hidden", "inert",
    "repeat-mode", "shuffle-on", "src"];
  if (!ANDROID) BAR_ATTRIBUTES.push("value");
  const PLAYER = "ytmusic-player #movie_player";
  const QUEUE = "ytmusic-player-queue";
  const QUEUE_ROW = "ytmusic-player-queue-item";
  const PLAY = "#play-pause-button, .play-pause-button";
  const PREVIOUS = ".previous-button";
  const NEXT = ".next-button";
  const REPEAT = ".repeat";
  const SHUFFLE = ".shuffle";
  const VOLUME = "#volume-slider, #expand-volume-slider";
  const PROGRESS = "#progress-bar";
  const COVER = "ytmusic-player-page .background-thumbnail img";

  const MEDIA_EVENTS = [
    "loadstart", "emptied", "loadedmetadata", "durationchange", "progress",
    "play", "playing", "pause", "waiting", "canplay", "seeking", "seeked",
    "timeupdate", "volumechange", "ended", "error",
  ];

  function text(parent, selector) {
    const element = parent?.querySelector(selector);
    return (element?.textContent || element?.getAttribute("title") || "").trim();
  }

  function artwork(parent, selector) {
    const image = parent?.querySelector(selector);
    const url = image?.src || image?.currentSrc;
    return url?.startsWith("https://") ? url : "";
  }

  function trackArtwork(thumbnail, cover) {
    if (!thumbnail) return "";
    const full = cover?.getAttribute("src");
    const imageId = (url) => url.replace(/=w\d+-h\d+[^/]*$/u, "");
    // Use the original large image only if both images belong to the same track.
    const sameImage = full?.startsWith("https://") && imageId(thumbnail) === imageId(full);
    const url = new URL(sameImage ? full : thumbnail);
    if (url.hostname.endsWith(".googleusercontent.com") || url.hostname.endsWith(".ggpht.com")) {
      url.pathname = url.pathname.replace(/=w(\d+)-h(\d+)(?=-|$)/u, (size, width, height) => {
        const edge = Math.max(Number(width), Number(height));
        if (edge <= 0 || edge >= 640) return size;
        const scale = 640 / edge;
        return "=w" + Math.round(width * scale) + "-h" + Math.round(height * scale);
      });
    }
    return url.href;
  }

  function numberAttribute(element, attribute) {
    const value = element?.getAttribute(attribute);
    if (value == null || value === "") return undefined;
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }

  function isDisabled(element) {
    // Violet makes the site root inert to remove background controls from the tab order.
    return !element || element.closest("[disabled], [aria-disabled='true'], [hidden], [inert]:not(ytmusic-app)") !== null;
  }

  function control(parent, selector) {
    for (const element of parent?.querySelectorAll(selector) ?? []) {
      const button = element.querySelector("button") || element;
      if (!isDisabled(button)) return button;
    }
    return null;
  }

  function changeSlider(slider, value) {
    if (isDisabled(slider)) return false;
    // Setting the reflected attribute also works from the extension's isolated world.
    slider.setAttribute("value", String(value));
    slider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    return true;
  }

  function sameState(left, right) {
    return left && Object.keys(right).every((key) => left[key] === right[key]);
  }

  function signedIn() {
    const navigation = document.querySelector("ytmusic-nav-bar");
    if (!isDisabled(navigation?.querySelector("a.sign-in-link"))) return false;
    if (!isDisabled(navigation?.querySelector("#avatar-btn, .avatar-button, ytmusic-settings-button"))) return true;
    return undefined;
  }

  class YouGUIPlayer {
    constructor(onState) {
      this.onState = onState;
      this.bar = null;
      this.player = null;
      this.cover = null;
      this.queue = null;
      this.queueRows = [];
      this.queueState = [];
      this.queueDirty = true;
      this.lyricsEnabled = false;
      this.lyricsPayload = "";
      this.lyrics = null;
      this.scheduled = false;
      this.closed = false;
      this.events = new AbortController();
      this.refresh = () => this.schedule();

      this.barObserver = new MutationObserver(this.refresh);
      this.playerObserver = new MutationObserver(this.refresh);
      this.coverObserver = new MutationObserver(this.refresh);
      this.queueObserver = new MutationObserver(() => {
        this.queueDirty = true;
        this.schedule();
      });
      this.discoveryObserver = new MutationObserver(this.refresh);

      const options = { capture: true, signal: this.events.signal };
      for (const event of MEDIA_EVENTS) {
        document.addEventListener(event, (message) => {
          const media = message.target;
          if (!(media instanceof HTMLMediaElement) || !media.closest(PLAYER)) return;
          if (event === "timeupdate" && Math.floor(media.currentTime) === this.lastState?.position) return;
          this.schedule();
        }, options);
      }
      document.addEventListener("yt-navigate-finish", this.refresh, options);
      document.addEventListener("yougui-lyrics-ready", this.refresh, options);
      this.schedule();
    }

    bindRoots() {
      const bar = document.querySelector(BAR);
      const player = document.querySelector(PLAYER);
      const cover = document.querySelector(COVER);
      const queue = document.querySelector(QUEUE);

      if (bar !== this.bar) {
        this.bar = bar;
        this.barObserver.disconnect();
        if (bar) {
          this.barObserver.observe(bar, {
            attributeFilter: BAR_ATTRIBUTES,
            childList: true,
            characterData: true,
            subtree: true,
          });
        }
      }
      if (player !== this.player) {
        this.player = player;
        this.playerObserver.disconnect();
        if (player) this.playerObserver.observe(player, { attributeFilter: ["class"], childList: true });
      }
      if (cover !== this.cover) {
        this.cover = cover;
        this.coverObserver.disconnect();
        if (cover) this.coverObserver.observe(cover, { attributeFilter: ["src"] });
      }
      if (queue !== this.queue) {
        this.queue = queue;
        this.queueDirty = true;
        this.queueObserver.disconnect();
        if (queue) {
          this.queueObserver.observe(queue, {
            attributeFilter: ["selected", "aria-current", "src"],
            childList: true,
            characterData: true,
            subtree: true,
          });
        }
      }

      // Initial rendering is asynchronous. After discovery, track scoped changes only.
      if (!bar || !player) {
        this.discoveryObserver.observe(document, { childList: true, subtree: true });
      } else {
        this.discoveryObserver.disconnect();
      }
    }

    schedule() {
      if (this.scheduled || this.closed) return;
      this.scheduled = true;
      queueMicrotask(() => {
        this.scheduled = false;
        if (this.closed) return;
        const state = this.snapshot();
        if (!sameState(this.lastState, state)) {
          const previous = this.lastState;
          const diagnostics = previous && globalThis.YouGUIDiagnostics;
          if (diagnostics && state.available) {
            if (state.title !== previous.title || state.artist !== previous.artist) {
              diagnostics.record("transport_track_changed");
            }
            if (previous.repeat !== undefined && state.repeat !== undefined && state.repeat !== previous.repeat) {
              diagnostics.record("transport_repeat_changed");
            }
            if (previous.shuffle !== undefined && state.shuffle !== undefined && state.shuffle !== previous.shuffle) {
              diagnostics.record("transport_shuffle_changed");
            }
          }
          this.lastState = state;
          this.onState(state);
        }
      });
    }

    readQueue() {
      if (!this.queueDirty) return this.queueState;
      this.queueDirty = false;
      this.queueRows = Array.from(this.queue?.querySelectorAll(QUEUE_ROW) ?? []);
      const queue = this.queueRows.map((row) => ({
        title: text(row, ".song-title"),
        artist: text(row, ".byline"),
        artwork: artwork(row, ".thumbnail img"),
        current: row.hasAttribute("selected") || row.getAttribute("aria-current") === "true",
      }));
      if (queue.length !== this.queueState.length || queue.some((row, index) => !sameState(this.queueState[index], row))) {
        this.queueState = queue;
      }
      return this.queueState;
    }

    setLyricsEnabled(enabled) {
      if (enabled === this.lyricsEnabled) return;
      this.lyricsEnabled = enabled;
      this.schedule();
    }

    readLyrics(title) {
      if (!title || !this.lyricsEnabled || this.ad) return null;
      let payload;
      const receive = (event) => { payload = event.detail; };
      document.addEventListener("yougui-lyrics-state", receive, { once: true });
      document.dispatchEvent(new CustomEvent("yougui-lyrics-read", { detail: title }));
      document.removeEventListener("yougui-lyrics-state", receive);
      if (typeof payload !== "string") return null;
      if (payload === this.lyricsPayload) return this.lyrics;

      try {
        const { text, source } = JSON.parse(payload);
        if (typeof text !== "string" || !text.trim() || typeof source !== "string") return null;
        this.lyricsPayload = payload;
        this.lyrics = { text, source };
        return this.lyrics;
      } catch {
        return null;
      }
    }

    get ad() {
      return this.player?.matches(".ad-showing, .ad-interrupting") ?? false;
    }

    get media() {
      return this.player?.querySelector("video.html5-main-video") ?? null;
    }

    snapshot() {
      this.bindRoots();
      const media = this.media;
      const slider = this.bar?.querySelector(PROGRESS);
      const volumeSlider = this.bar?.querySelector(VOLUME);
      const title = text(this.bar, ".content-info-wrapper .title");
      const thumbnail = artwork(this.bar, "img.image");
      const duration = Number.isFinite(media?.duration) && !this.ad ? media.duration : null;
      const available = Boolean(title && !isDisabled(this.bar));
      const repeatMode = this.bar?.getAttribute("repeat-mode")?.toLowerCase();
      const nativeSpinner = this.bar?.querySelector(".spinner-container:not([hidden]) #buffering-spinner[active]");

      let notice = "";
      if (this.ad) {
        notice = "Реклама YouTube Music";
      } else if (media?.error || this.player?.classList.contains("ytp-error")) {
        notice = "Ошибка воспроизведения в YouTube Music";
      }

      return {
        title,
        artist: text(this.bar, ".content-info-wrapper .byline").split(/\s+[•·]\s+/u)[0],
        artwork: trackArtwork(thumbnail, this.cover),
        thumbnail,
        position: this.ad ? numberAttribute(slider, "aria-valuenow") || 0 : Math.floor(media?.currentTime || 0),
        duration,
        seekable: Boolean(duration && media?.seekable.length && !isDisabled(slider)),
        paused: media?.paused ?? true,
        buffering: Boolean(!this.ad && available && (nativeSpinner || (media && !media.paused && media.readyState < 3))),
        volume: numberAttribute(volumeSlider, "value") ?? Math.round((media?.volume ?? 1) * 100),
        muted: media?.muted ?? false,
        canToggle: available && Boolean((ANDROID && !this.ad && media) || this.findControl(PLAY)),
        canPrevious: available && !this.ad && Boolean(this.findControl(PREVIOUS)),
        canNext: available && !this.ad && Boolean(this.findControl(NEXT)),
        queue: this.readQueue(),
        lyrics: this.readLyrics(available ? title : ""),
        available,
        repeat: control(this.bar, REPEAT) && ["none", "all", "one"].includes(repeatMode) ? repeatMode : undefined,
        shuffle: control(this.bar, SHUFFLE) ? this.bar.hasAttribute("shuffle-on") : undefined,
        signedIn: signedIn(),
        notice,
      };
    }

    findControl(selector) {
      const current = control(this.bar, selector);
      if (current || !ANDROID) return current;
      for (const bar of document.querySelectorAll(BAR)) {
        if (bar === this.bar) continue;
        const alternate = control(bar, selector);
        if (alternate) return alternate;
      }
      return null;
    }

    clickControl(selector, allowAd = false) {
      if (this.ad && !allowAd) return false;
      const button = this.findControl(selector);
      if (!button) return false;
      button.click();
      return true;
    }

    toggle() {
      if (!ANDROID) return this.clickControl(PLAY, true);
      this.bindRoots();
      const media = this.media;
      const diagnostics = globalThis.YouGUIDiagnostics;
      if (this.ad || !media || (!media.currentSrc && media.readyState === 0)) {
        const clicked = this.clickControl(PLAY, true);
        diagnostics?.record(clicked ? "transport_site_button" : "transport_missing");
        return clicked;
      }
      if (!media.paused && !media.ended) {
        diagnostics?.record("transport_pause_request");
        media.pause();
      } else {
        diagnostics?.record("transport_play_request");
        media.play().catch((error) => {
          diagnostics?.record(error?.name === "NotAllowedError" ? "transport_play_denied"
            : error?.name === "AbortError" ? "transport_play_interrupted" : "transport_play_failed");
        });
      }
      return true;
    }

    skip(selector, playerMethod) {
      if (!ANDROID) return this.clickControl(selector);
      this.bindRoots();
      if (this.ad) return false;
      const diagnostics = globalThis.YouGUIDiagnostics;
      if (typeof this.player?.[playerMethod] === "function") {
        try {
          this.player[playerMethod]();
          diagnostics?.record("transport_skip_player");
          return true;
        } catch {
          diagnostics?.record("transport_skip_player_error");
        }
      }
      const clicked = this.clickControl(selector);
      diagnostics?.record(clicked ? "transport_skip_site_button" : "transport_missing");
      return clicked;
    }

    previous() {
      return this.skip(PREVIOUS, "previousVideo");
    }

    next() {
      return this.skip(NEXT, "nextVideo");
    }

    seek(seconds) {
      const state = this.snapshot();
      if (!Number.isFinite(seconds) || !state.seekable) return false;
      return changeSlider(this.bar.querySelector(PROGRESS), Math.max(0, Math.min(state.duration, seconds)));
    }

    setVolume(percent) {
      if (!Number.isFinite(percent)) return false;
      return changeSlider(this.bar?.querySelector(VOLUME), Math.max(0, Math.min(100, Math.round(percent))));
    }

    selectQueue(index) {
      if (this.ad || !Number.isInteger(index) || index < 0) return false;
      const row = this.queueRows[index];
      if (!row?.isConnected) return false;
      const published = this.lastState?.queue[index] ?? this.queueState[index];
      if (!published || text(row, ".song-title") !== published.title || text(row, ".byline") !== published.artist) return false;
      const selector = "ytmusic-play-button-renderer";
      let button = control(row, selector);
      if (!button && ANDROID && row.matches("[is-mobile-web][clickable]")) {
        // The mobile layout hides the thumbnail control while the Violet queue is open.
        const mobileButton = row.querySelector(selector);
        if (mobileButton && !mobileButton.closest("[disabled], [aria-disabled='true']")) {
          button = mobileButton;
        }
      }
      if (!button) return false;
      button.click();
      return true;
    }

    toggleRepeat() {
      return this.clickControl(REPEAT);
    }

    toggleShuffle() {
      return this.clickControl(SHUFFLE);
    }

    close() {
      this.closed = true;
      this.events.abort();
      this.barObserver.disconnect();
      this.playerObserver.disconnect();
      this.coverObserver.disconnect();
      this.queueObserver.disconnect();
      this.discoveryObserver.disconnect();
    }
  }

  globalThis.YouGUIPlayer = YouGUIPlayer;
})();

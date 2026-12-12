(() => {
  "use strict";

  const BAR = "ytmusic-player-bar, ytmusic-miniplayer";
  const PANELS = BAR + ", ytmusic-player-page ytmusic-player-controls";
  const TITLE = ".content-info-wrapper .title, .ytmusicTrackInfoTitle";
  const PLAYER = "ytmusic-player #movie_player";
  const QUEUE = "ytmusic-player-queue";
  const LYRICS_AVAILABLE = Object.freeze({ available: true });
  const QUEUE_ROW = "ytmusic-player-queue-item";
  const PLAY = "#play-pause-button, .play-pause-button, .ytmusicPlayerControlsPlayPauseButton button, .ytMusicSmallViewportMiniplayerPlayPauseButton button";
  const PREVIOUS = ".previous-button, .ytmusicPlayerControlsPreviousButton button";
  const NEXT = ".next-button, .ytmusicPlayerControlsNextButton button, .ytMusicSmallViewportMiniplayerNextButton button";
  const REPEAT = ".repeat, .ytmusicPlayerControlsRepeatButton button";
  const SHUFFLE = ".shuffle, .ytmusicPlayerControlsShuffleButton button";
  const VOLUME = "#volume-slider, #expand-volume-slider, .ytMusicMiniPlayerVolumePopup input[type=range]";
  const PROGRESS = "#progress-bar, input.ytMusicMiniPlayerProgressBar";
  const COVER = "ytmusic-player-page .background-thumbnail img";
  const ROOTS = [PANELS, QUEUE, QUEUE_ROW, COVER].join(", ");

  const MEDIA_EVENTS = [
    "loadstart", "emptied", "loadedmetadata", "durationchange", "progress",
    "play", "playing", "pause", "waiting", "canplay", "seeking", "seeked",
    "timeupdate", "volumechange", "ended", "error",
  ];

  function text(parent, selector) {
    const element = parent?.querySelector(selector);
    return (element?.textContent || element?.getAttribute("title") || "").trim();
  }

  function errorPartShown(element, player) {
    // Violet can cover a collapsed native player. Only hiding inside the player
    // tells us that YouTube dismissed this alert.
    for (let node = element; node && node !== player; node = node.parentElement) {
      if (node.hidden || node.getAttribute("aria-hidden") === "true" || getComputedStyle(node).display === "none") return false;
    }
    return getComputedStyle(element).visibility === "visible" || getComputedStyle(player).visibility !== "visible";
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

  function sliderValue(slider) {
    return slider instanceof HTMLInputElement ? slider.valueAsNumber : numberAttribute(slider, "value");
  }

  function repeatMode(button) {
    const mode = button?.closest(BAR).getAttribute("repeat-mode")?.toLowerCase();
    if (["none", "all", "one"].includes(mode)) return mode;
    const pressed = button?.getAttribute("aria-pressed");
    if (pressed === "true") return "on";
    if (pressed === "false") return "none";
    return undefined;
  }

  function changeSlider(slider, value) {
    if (isDisabled(slider)) return false;
    if (slider instanceof HTMLInputElement) {
      slider.value = String(value);
      slider.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      return true;
    }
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

  // Even phases are gaps, odd phases are active cues. A phase changes only at a cue boundary.
  function lyricPhase(lyrics, seconds) {
    const cues = lyrics?.cues;
    if (!cues) return 0;
    const milliseconds = seconds * 1000;
    const index = cues.findLastIndex(({ start }) => start <= milliseconds);
    if (index < 0) return 0;
    return index * 2 + (milliseconds < cues[index].end ? 1 : 2);
  }

  class YouGUIPlayer {
    constructor(onState) {
      this.onState = onState;
      this.panels = [];
      this.player = null;
      this.cover = null;
      this.queue = null;
      this.queueRows = [];
      this.queueState = [];
      this.queueDirty = true;
      this.lyricsEnabled = false;
      this.lyricsVisible = true;
      this.lyricsPayload = "";
      this.lyrics = null;
      this.scheduled = false;
      this.closed = false;
      this.events = new AbortController();
      this.refresh = () => this.schedule();

      this.panelObserver = new MutationObserver(this.refresh);
      this.playerObserver = new MutationObserver((changes) => {
        // Ignore animation and control mutations while there is no error layer.
        if (changes.some(({ target }) => target === this.player) || this.lastState?.hasPlaybackError ||
            this.recoveredError || this.player?.querySelector(".ytp-error")) this.schedule();
      });
      this.coverObserver = new MutationObserver(this.refresh);
      this.queueObserver = new MutationObserver(() => {
        this.queueDirty = true;
        this.schedule();
      });
      this.discoveryObserver = new MutationObserver((records) => {
        if (!this.player?.isConnected || !this.panels.length || this.panels.some((bar) => !bar.isConnected) ||
            (this.queue && !this.queue.isConnected) || (this.cover && !this.cover.isConnected) ||
            records.some((record) => Array.from(record.addedNodes).some((node) =>
              node.nodeType === Node.ELEMENT_NODE && (node.matches(ROOTS) || node.querySelector(ROOTS))))) {
          this.schedule();
        }
      });
      this.discoveryObserver.observe(document, { childList: true, subtree: true });

      const options = { capture: true, signal: this.events.signal };
      for (const event of MEDIA_EVENTS) {
        document.addEventListener(event, (message) => {
          const media = message.target;
          if (!(media instanceof HTMLMediaElement) || !media.closest(PLAYER)) return;
          if (event === "loadstart" || event === "error") this.recoveredError = null;
          if (event === "timeupdate" && Math.floor(media.currentTime) === this.lastState?.position &&
              lyricPhase(this.lastState.lyrics, media.currentTime) === this.lastState.lyricPhase) return;
          this.schedule();
        }, options);
      }
      document.addEventListener("yt-navigate-finish", this.refresh, options);
      document.addEventListener("yougui-lyrics-ready", this.refresh, options);
      this.schedule();
    }

    bindRoots() {
      // The player page may prepend a second copy with its progress control disabled.
      const panels = Array.from(document.querySelectorAll(PANELS)).sort((a, b) =>
        Number(a.hasAttribute("disable-progress-bar")) - Number(b.hasAttribute("disable-progress-bar")));
      const player = document.querySelector(PLAYER);
      const cover = document.querySelector(COVER);
      // During navigation an empty queue can remain ahead of the live one.
      const queues = document.querySelectorAll(QUEUE);
      let queue = queues[0] ?? null;
      if (queues.length > 1) {
        const candidates = Array.from(queues);
        const selected = QUEUE_ROW + "[selected], " + QUEUE_ROW + '[aria-current="true"]';
        queue = candidates.find(node => !isDisabled(node) && node.querySelector(selected)) ||
          candidates.find(node => !isDisabled(node) && node.querySelector(QUEUE_ROW)) ||
          candidates.find(node => node.querySelector(QUEUE_ROW)) || queue;
      }

      if (panels.length !== this.panels.length || panels.some((panel, i) => panel !== this.panels[i])) {
        this.panels = panels;
        this.panelObserver.disconnect();
        for (const panel of panels) {
          this.panelObserver.observe(panel, {
            attributeFilter: ["active", "aria-pressed", "aria-label", "aria-disabled", "disabled", "hidden", "inert", "repeat-mode", "shuffle-on", "src", "value"],
            childList: true,
            characterData: true,
            subtree: true,
          });
        }
      }
      if (player !== this.player) {
        this.player = player;
        this.playerObserver.disconnect();
        this.recoveredError = null;
        if (player) this.playerObserver.observe(player, {
          attributeFilter: ["class", "style", "hidden", "aria-hidden"],
          childList: true, characterData: true, subtree: true,
        });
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
    }

    panelControl(selector) {
      let collapsed = null;
      const slider = selector === PROGRESS || selector === VOLUME;
      for (const panel of this.panels) {
        if (isDisabled(panel)) continue;
        // Mobile YouTube Music can delegate seeking to its expanded transport.
        if (selector !== PROGRESS && !panel.matches(BAR)) continue;
        for (const element of panel.querySelectorAll(selector)) {
          const target = slider ? element : element.querySelector("button") || element;
          if (isDisabled(target)) continue;
          if (target.checkVisibility({ visibilityProperty: true })) return target;
          // Responsive controls and the volume popup can be collapsed by CSS
          // while their native handlers still work. Prefer a rendered copy.
          collapsed ??= target;
        }
      }
      return collapsed;
    }

    schedule() {
      if (this.scheduled || this.closed) return;
      this.scheduled = true;
      queueMicrotask(() => {
        this.scheduled = false;
        if (this.closed) return;
        const state = this.snapshot();
        if (!sameState(this.lastState, state)) {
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

    setLyricsVisible(visible) {
      this.lyricsVisible = visible;
      this.schedule();
    }

    readLyrics(title) {
      if (!title || !this.lyricsEnabled || this.ad) return null;
      let payload;
      const receive = (event) => { payload = event.detail; };
      document.addEventListener("yougui-lyrics-state", receive, { once: true });
      const request = this.lyricsVisible ? "yougui-lyrics-read" : "yougui-lyrics-probe";
      document.dispatchEvent(new CustomEvent(request, { detail: title }));
      document.removeEventListener("yougui-lyrics-state", receive);
      if (!this.lyricsVisible) return payload === "available" ? LYRICS_AVAILABLE : null;
      if (typeof payload !== "string") return null;
      if (payload === this.lyricsPayload) return this.lyrics;

      try {
        const { text, source, cues } = JSON.parse(payload);
        if (typeof text !== "string" || !text.trim() || typeof source !== "string") return null;
        this.lyricsPayload = payload;
        const validCues = Array.isArray(cues) && cues.length > 0 && cues.every((cue, index) =>
          cue && typeof cue.text === "string" && Number.isFinite(cue.start) && Number.isFinite(cue.end) &&
          cue.start >= 0 && cue.end > cue.start && (index === 0 || cue.start > cues[index - 1].start));
        this.lyrics = { text, source, cues: validCues ? cues : null };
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

    playbackError(media) {
      const player = this.player;
      const fallback = "Ошибка воспроизведения в YouTube Music";
      let layer = player?.querySelector(".ytp-error");
      if (layer && !errorPartShown(layer, player)) layer = null;
      let message = "";
      if (layer || player?.classList.contains("ytp-error")) {
        layer ??= player;
        const parts = [...layer.querySelectorAll(".ytp-error-content-wrap-reason, .ytp-error-content-wrap-subreason")];
        if (parts.length) {
          message = parts.filter((part) => errorPartShown(part, player)).map((part) => part.innerText.trim()).join(" ");
        } else if (layer !== player) {
          message = layer.innerText;
        }
        message = message.replace(/\s+/gu, " ").trim();
      }

      if (media?.error) return message || fallback;
      if (!message && player?.classList.contains("ytp-error")) message = fallback;
      if (!message) {
        this.recoveredError = null;
        return "";
      }
      // YouTube sometimes keeps the old alert in the DOM after playback starts.
      if (media && !media.paused && media.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        this.recoveredError = { layer, message };
      }
      if (this.recoveredError?.layer === layer && this.recoveredError.message === message) return "";
      this.recoveredError = null;
      return message;
    }

    snapshot() {
      this.bindRoots();
      const media = this.media;
      const slider = this.panelControl(PROGRESS);
      const volumeSlider = this.panelControl(VOLUME);
      const bar = this.panels.find((panel) => panel.matches(BAR) && !isDisabled(panel) && text(panel, TITLE));
      const liveQueue = this.readQueue();
      if (this.selection && (this.ad || media?.error || media?.ended ||
          liveQueue.some(item => item.current && item.title === this.selection.item.title))) {
        this.clearSelection();
      }
      // Only bridge a short gap after a manual click. Never reuse detached
      // DOM nodes or make a previous queue actionable during a rebuild.
      const pending = media && this.selection;
      const queue = liveQueue.length || !pending ? liveQueue : pending.queue;
      const fallback = !bar && !this.ad && media && !media.ended ?
        queue.find(item => item.current) ?? pending?.item : null;
      const metadata = !bar && media && !media.paused && !this.ad ? navigator.mediaSession?.metadata : null;
      const title = text(bar, TITLE) || fallback?.title || metadata?.title || "";
      const thumbnail = artwork(bar, "img.image, .ytmusicTrackInfoThumbnailWrapper img") ||
        fallback?.artwork || metadata?.artwork?.[0]?.src || "";
      const duration = Number.isFinite(media?.duration) && !this.ad ? media.duration : null;
      const available = Boolean(title);
      const repeatButton = this.panelControl(REPEAT);
      const shuffleButton = this.panelControl(SHUFFLE);
      const nativeSpinner = bar?.querySelector(".spinner-container:not([hidden]) #buffering-spinner[active]");

      const playbackError = this.ad ? "" : this.playbackError(media);
      const lyrics = this.readLyrics(available ? title : "");

      return {
        title,
        artist: text(bar, ".content-info-wrapper .byline, .ytmusicTrackInfoBylineItem").split(/\s+[•·]\s+/u)[0] || fallback?.artist || metadata?.artist || "",
        artwork: trackArtwork(thumbnail, this.cover),
        thumbnail,
        position: this.ad ? numberAttribute(slider, "aria-valuenow") || 0 : Math.floor(media?.currentTime || 0),
        duration,
        seekable: this.canSeek(slider),
        paused: media?.paused ?? true,
        buffering: Boolean(!this.ad && available && (nativeSpinner || (media && !media.paused && media.readyState < 3))),
        volume: sliderValue(volumeSlider) ?? Math.round((media?.volume ?? 1) * 100),
        muted: media?.muted ?? false,
        canToggle: available && Boolean(this.panelControl(PLAY)),
        canPrevious: available && !this.ad && Boolean(this.panelControl(PREVIOUS)),
        canNext: available && !this.ad && Boolean(this.panelControl(NEXT)),
        queue,
        lyrics,
        lyricPhase: lyricPhase(lyrics, media?.currentTime || 0),
        lyricsSeeking: Boolean(lyrics?.cues && media?.seeking),
        available,
        repeat: repeatMode(repeatButton),
        repeatLabel: repeatButton?.closest("ytmusic-miniplayer") ? repeatButton.getAttribute("aria-label") : null,
        shuffle: shuffleButton ? shuffleButton.getAttribute("aria-pressed") === "true" ||
          shuffleButton.closest(BAR).hasAttribute("shuffle-on") : undefined,
        signedIn: signedIn(),
        hasPlaybackError: Boolean(playbackError),
        notice: this.ad ? "Реклама YouTube Music" : playbackError,
      };
    }

    clickControl(selector, allowAd = false) {
      this.bindRoots();
      if (this.ad && !allowAd) return false;
      const button = this.panelControl(selector);
      if (!button) return false;
      button.click();
      return true;
    }

    toggle() {
      return this.clickControl(PLAY, true);
    }

    previous() {
      return this.clickControl(PREVIOUS);
    }

    next() {
      return this.clickControl(NEXT);
    }

    canSeek(slider) {
      const media = this.media;
      return Boolean(slider && !this.ad && Number.isFinite(media?.duration) && media.duration > 0 && media.seekable.length);
    }

    seek(seconds) {
      this.bindRoots();
      const slider = this.panelControl(PROGRESS);
      if (!Number.isFinite(seconds) || !this.canSeek(slider)) return false;
      return changeSlider(slider, Math.max(0, Math.min(this.media.duration, seconds)));
    }

    setVolume(percent) {
      if (!Number.isFinite(percent)) return false;
      this.bindRoots();
      const value = Math.max(0, Math.min(100, Math.round(percent)));
      const slider = this.panelControl(VOLUME);
      if (slider) return changeSlider(slider, value);
      // The compact miniplayer omits the native volume control.
      const media = this.media;
      if (!media || !this.panels.some((bar) => bar.querySelector(".ytMusicSmallViewportMiniplayerHost"))) return false;
      media.volume = value / 100;
      media.muted = value === 0;
      return true;
    }

    clearSelection() {
      if (!this.selection) return;
      clearTimeout(this.selection.timer);
      this.selection = null;
    }

    selectQueue(index) {
      if (this.ad || !Number.isInteger(index) || index < 0) return false;
      const row = this.queueRows[index];
      if (!row?.isConnected) return false;
      const published = this.lastState?.queue[index] ?? this.queueState[index];
      if (!published || text(row, ".song-title") !== published.title || text(row, ".byline") !== published.artist) return false;
      const button = control(row, "ytmusic-play-button-renderer");
      if (!button) return false;
      this.clearSelection();
      this.selection = {
        item: published,
        queue: this.queueState.map((item, i) =>
          item.current === (i === index) ? item : { ...item, current: i === index }),
        timer: setTimeout(() => {
          this.clearSelection();
          this.schedule();
        }, 3000),
      };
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
      this.clearSelection();
      this.closed = true;
      this.events.abort();
      this.panelObserver.disconnect();
      this.playerObserver.disconnect();
      this.coverObserver.disconnect();
      this.queueObserver.disconnect();
      this.discoveryObserver.disconnect();
    }
  }

  globalThis.YouGUIPlayer = YouGUIPlayer;
})();

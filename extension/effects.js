(() => {
  "use strict";

  const MEDIA = "ytmusic-player #movie_player video.html5-main-video";
  const DEFAULTS = { bass: 0, treble: 0, balance: 0, normalize: false };

  function clamp(value, limit) {
    return Number.isFinite(value) ? Math.min(limit, Math.max(-limit, value)) : 0;
  }

  function canProcess(media) {
    if (!media.currentSrc) return false;
    const url = new URL(media.currentSrc);
    return url.origin === location.origin && (url.protocol === "https:" || url.protocol === "blob:");
  }

  class YouGUIEffects {
    constructor(onStatus) {
      this.onStatus = onStatus;
      this.settings = DEFAULTS;
      this.status = "";
      this.sources = new WeakMap();
      this.audio = null;
      this.media = null;
      this.context = null;
      this.starting = null;
      this.suspendTimer = null;

      const update = (event) => {
        if (event.target === this.media || event.target.matches?.(MEDIA)) this.refresh();
      };
      for (const type of ["playing", "pause", "ended", "emptied", "loadedmetadata"]) {
        document.addEventListener(type, update, true);
      }
      document.addEventListener("click", () => {
        if (this.active && this.context?.state !== "running") this.refresh();
      }, true);
    }

    get active() {
      const { bass, treble, balance, normalize } = this.settings;
      return Boolean(bass || treble || balance || normalize);
    }

    set({ bass, treble, balance, normalize } = DEFAULTS) {
      this.settings = {
        bass: clamp(bass, 12),
        treble: clamp(treble, 12),
        balance: clamp(balance, 100),
        normalize: normalize === true,
      };
      this.refresh();
    }

    report(message) {
      if (message === this.status) return;
      this.status = message;
      this.onStatus?.(message);
    }

    refresh() {
      const media = document.querySelector(MEDIA);
      if (this.media && this.media !== media) {
        this.route(this.media, false);
        this.media = null;
      }

      if (!this.active) {
        if (this.media) this.route(this.media, false);
        this.report("");
      }

      if (!media || media.paused || media.ended) {
        if (this.active && !this.media) this.report("Эффекты включатся при воспроизведении.");
        this.suspend();
        return;
      }

      clearTimeout(this.suspendTimer);
      if (!this.active) {
        // A previously routed element still plays through this context after reinsertion.
        if (this.sources.has(media)) this.context.resume().catch(() => {});
        return;
      }
      if (media.readyState < HTMLMediaElement.HAVE_METADATA) return;

      // Official playback normally uses a same-origin MediaSource URL.
      // Keep native playback for other sources to avoid CORS-silenced audio.
      if (!canProcess(media)) {
        this.report("Для этого источника звуковые эффекты недоступны.");
        return;
      }
      if (this.context?.state === "running" && this.media === media) {
        this.route(media, true);
        this.apply();
        this.report("");
        return;
      }
      if (!navigator.userActivation.hasBeenActive) {
        this.report("Нажмите в окне плеера, чтобы включить эффекты.");
        return;
      }
      if (this.starting) return;

      this.starting = this.activate(media).finally(() => {
        this.starting = null;
        if (media !== document.querySelector(MEDIA)) this.refresh();
      });
    }

    async activate(media) {
      try {
        this.context ??= new AudioContext({ latencyHint: "playback" });
        await this.context.resume();
        if (!this.active || media.paused || media.ended ||
            media !== document.querySelector(MEDIA) || !canProcess(media)) return;

        this.audio ??= this.createGraph();
        this.media = media;
        this.route(media, true);
        this.apply();
        this.report("");
      } catch {
        if (this.sources.has(media)) this.route(media, false);
        else this.suspend();
        this.report("Chromium не смог включить звуковые эффекты.");
      }
    }

    createGraph() {
      const context = this.context;
      const headroom = context.createGain();
      const bass = context.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 140;
      const treble = context.createBiquadFilter();
      treble.type = "highshelf";
      treble.frequency.value = 4500;
      const balance = context.createStereoPanner();
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 16;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.012;
      compressor.release.value = 0.3;

      headroom.connect(bass).connect(treble).connect(balance);
      compressor.connect(context.destination);
      return { headroom, bass, treble, balance, compressor, compressed: null };
    }

    route(media, effects) {
      let entry = this.sources.get(media);
      if (!entry) {
        if (!effects) return;
        entry = { node: this.context.createMediaElementSource(media), destination: null };
        this.sources.set(media, entry);
      }
      const destination = effects ? this.audio.headroom : this.context.destination;
      if (entry.destination === destination) return;
      entry.node.disconnect();
      entry.node.connect(destination);
      entry.destination = destination;
    }

    apply() {
      const { bass, treble, balance, normalize } = this.settings;
      const audio = this.audio;
      const now = this.context.currentTime;
      const gain = Math.pow(10, -Math.max(0, bass, treble) / 20);
      audio.headroom.gain.setTargetAtTime(gain, now, 0.02);
      audio.bass.gain.setTargetAtTime(bass, now, 0.02);
      audio.treble.gain.setTargetAtTime(treble, now, 0.02);
      audio.balance.pan.setTargetAtTime(balance / 100, now, 0.02);

      if (audio.compressed !== normalize) {
        audio.balance.disconnect();
        audio.balance.connect(normalize ? audio.compressor : this.context.destination);
        audio.compressed = normalize;
      }
    }

    suspend() {
      clearTimeout(this.suspendTimer);
      if (!this.context || this.context.state !== "running") return;
      this.suspendTimer = setTimeout(() => {
        if (document.querySelector(MEDIA)?.paused !== false) this.context.suspend().catch(() => {});
      }, 180);
    }
  }

  globalThis.YouGUIEffects = YouGUIEffects;
})();

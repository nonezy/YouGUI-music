(() => {
  "use strict";

  class YouGUISpectrumSignal {
    constructor(onChange) {
      this.onChange = onChange;
      this.media = null;
      this.mediaEvents = null;
      this.capture = null;
      this.captureSource = null;
      this.captureEvents = null;
      this.track = null;
      this.source = null;
      this.context = null;
      this.contextAnalyser = null;
      this.liveAnalyser = null;
      this.failedSource = null;
    }

    get analyser() {
      return this.liveAnalyser;
    }

    set(media) {
      if (media === this.media) return;
      this.mediaEvents?.abort();
      this.stopCapture();
      this.media = media;
      this.failedSource = null;
      if (!media) return;

      this.mediaEvents = new AbortController();
      const signal = this.mediaEvents.signal;
      const update = () => this.refresh();
      for (const event of ["loadedmetadata", "playing", "pause", "ended", "emptied", "volumechange"]) {
        media.addEventListener(event, update, { signal });
      }
      const startFromGesture = (event) => {
        if (!event.isTrusted) return;
        this.refresh();
        this.resumeContext();
      };
      for (const event of ["click", "keydown"]) {
        document.addEventListener(event, startFromGesture, { capture: true, signal });
      }
      this.refresh();
    }

    refresh() {
      const media = this.media;
      if (!media || media.paused || media.ended || media.muted || media.volume === 0 ||
          media.readyState < HTMLMediaElement.HAVE_METADATA || !media.currentSrc) {
        this.stopCapture();
        return;
      }
      if (this.capture && this.captureSource !== media.currentSrc) this.stopCapture();
      if (this.capture || this.failedSource === media.currentSrc || !navigator.userActivation.hasBeenActive ||
          typeof media.captureStream !== "function" || typeof AudioContext !== "function" ||
          typeof AudioContext.prototype.setSinkId !== "function") return;

      try {
        this.capture = media.captureStream();
        this.captureSource = media.currentSrc;
        this.captureEvents = new AbortController();
        const signal = this.captureEvents.signal;
        this.capture.addEventListener("addtrack", () => this.syncTracks(), { signal });
        this.capture.addEventListener("removetrack", () => this.syncTracks(), { signal });
        this.syncTracks();
      } catch {
        this.failedSource = media.currentSrc;
        this.stopCapture();
      }
    }

    syncTracks() {
      const capture = this.capture;
      if (!capture) return;

      // The visualizer only needs audio, even when the player is showing a video.
      for (const video of capture.getVideoTracks()) {
        video.stop();
        capture.removeTrack(video);
      }

      const next = capture.getAudioTracks().find((track) => track.readyState === "live");
      if (next === this.track) return;
      this.source?.disconnect();
      this.source = null;
      this.track = next;
      if (!next) {
        this.stopContext();
        return;
      }

      next.addEventListener("ended", () => this.syncTracks(), {
        once: true, signal: this.captureEvents.signal,
      });
      try {
        this.context ??= this.createContext();
        this.source = this.context.createMediaStreamSource(new MediaStream([next]));
        this.source.connect(this.contextAnalyser);
        this.updateAvailability();
        this.resumeContext();
      } catch {
        this.failedSource = this.media?.currentSrc;
        this.stopCapture();
      }
    }

    createContext() {
      const context = new AudioContext({ sinkId: { type: "none" }, latencyHint: "playback" });
      if (context.sinkId?.type !== "none") {
        context.close().catch(() => {});
        throw new Error("Silent AudioContext unavailable");
      }
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -86;
      analyser.maxDecibels = -23;
      // An AnalyserNode needs no connection to the audible destination.
      this.contextAnalyser = analyser;
      context.addEventListener("statechange", () => {
        if (this.context === context) this.updateAvailability();
      });
      return context;
    }

    resumeContext() {
      const context = this.context;
      if (context && context.state === "suspended") {
        context.resume().catch(() => {});
      }
    }

    updateAvailability() {
      this.setAnalyser(this.track && this.context?.state === "running" ? this.contextAnalyser : null);
    }

    setAnalyser(analyser) {
      if (this.liveAnalyser === analyser) return;
      this.liveAnalyser = analyser;
      this.onChange?.(analyser);
    }

    stopCapture() {
      this.captureEvents?.abort();
      this.captureEvents = null;
      const capture = this.capture;
      this.capture = null;
      this.captureSource = null;
      for (const track of capture?.getTracks() ?? []) track.stop();
      this.track = null;
      this.stopContext();
    }

    stopContext() {
      const context = this.context;
      this.context = null;
      this.source?.disconnect();
      this.source = null;
      this.contextAnalyser = null;
      this.setAnalyser(null);
      if (context && context.state !== "closed") context.close().catch(() => {});
    }
  }

  globalThis.YouGUISpectrumSignal = YouGUISpectrumSignal;
})();

(() => {
  "use strict";

  const FRAME_INTERVAL = 1000 / 60;
  const RESOLUTION_SCALE = 1.5;
  const GLOW_GAIN = 2;
  const QUIET_LEVEL = -82;
  const FULL_LEVEL = -25;
  const VIOLET = "133, 86, 190";
  const GLOWS = [
    { from: 40, to: 190, x: 52, y: 223, radius: 223, opacity: .28 },
    { from: 190, to: 2100, x: 86, y: 38, radius: 173, opacity: .20 },
    { from: 2100, to: 12000, x: 348, y: 211, radius: 177, opacity: .20 },
  ];

  class YouGUISpectrumCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      canvas.width = 384 * RESOLUTION_SCALE;
      canvas.height = 256 * RESOLUTION_SCALE;
      this.context = canvas.getContext("2d");
      this.analyser = null;
      this.bands = [];
      this.frame = null;
      this.lastFrame = null;
      this.drawFrame = (time) => this.tick(time);
      if (!this.context) return;

      // Rasterize the static gradients once so each frame only blends their layers.
      this.glows = GLOWS.map(({ x, y, radius, opacity }) => {
        const layer = canvas.ownerDocument.createElement("canvas");
        layer.width = canvas.width;
        layer.height = canvas.height;
        const context = layer.getContext("2d");
        const centerX = x * RESOLUTION_SCALE;
        const centerY = y * RESOLUTION_SCALE;
        const gradient = context.createRadialGradient(centerX, centerY, 0,
          centerX, centerY, radius * RESOLUTION_SCALE);
        const intensity = opacity * GLOW_GAIN;
        gradient.addColorStop(0, `rgba(${VIOLET},${intensity})`);
        gradient.addColorStop(.52, `rgba(${VIOLET},${intensity * .43})`);
        gradient.addColorStop(1, `rgba(${VIOLET},0)`);
        context.fillStyle = gradient;
        context.fillRect(0, 0, layer.width, layer.height);
        return layer;
      });
    }

    setAnalyser(analyser) {
      if (!this.context || this.analyser === analyser) return;
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
      this.lastFrame = null;
      this.analyser = analyser;
      this.canvas.classList.remove("is-active");
      if (!analyser) return;

      this.bins = new Float32Array(analyser.frequencyBinCount);
      const binWidth = analyser.context.sampleRate / analyser.fftSize;
      this.bands = GLOWS.map(({ from, to }) => ({
        start: Math.max(1, Math.ceil(from / binWidth)),
        end: Math.min(this.bins.length, Math.ceil(to / binWidth)),
        level: 0,
      }));
      this.frame = requestAnimationFrame(this.drawFrame);
    }

    tick(time) {
      const elapsed = this.lastFrame === null ? FRAME_INTERVAL : time - this.lastFrame;
      // Leave room for timestamp rounding on 60 Hz displays.
      if (elapsed >= FRAME_INTERVAL - 1) {
        this.analyser.getFloatFrequencyData(this.bins);
        const duration = Math.min(elapsed, 80);
        const attack = 1 - Math.exp(-duration / 50);
        const release = 1 - Math.exp(-duration / 220);
        for (const band of this.bands) {
          let peak = QUIET_LEVEL;
          for (let bin = band.start; bin < band.end; bin++) {
            peak = Math.max(peak, this.bins[bin]);
          }
          const normalized = Math.min(1, (peak - QUIET_LEVEL) / (FULL_LEVEL - QUIET_LEVEL));
          const target = normalized ** 1.55;
          band.level += (target - band.level) * (target > band.level ? attack : release);
        }
        this.paint();
        this.lastFrame = time;
      }
      this.frame = requestAnimationFrame(this.drawFrame);
    }

    paint() {
      const active = this.bands.some(({ level }) => level >= .008);
      this.canvas.classList.toggle("is-active", active);
      if (!active) return;

      const { context, canvas: { width, height } } = this;
      context.clearRect(0, 0, width, height);
      this.bands.forEach(({ level }, index) => {
        if (level < .008) return;
        context.globalAlpha = level;
        context.drawImage(this.glows[index], 0, 0);
      });
    }
  }

  globalThis.YouGUISpectrumCanvas = YouGUISpectrumCanvas;
})();

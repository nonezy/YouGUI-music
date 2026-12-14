(() => {
  "use strict";

  const FRAME_INTERVAL = 1000 / 60;
  const WIDTH = 384;
  const HEIGHT = 256;
  const MAX_PIXELS = 2560 * 1440;
  const FALLOFF = 4.5; // Preserve ~43% intensity at 52% of the original radius.
  const GLOW_GAIN = 2;
  const QUIET_LEVEL = -82;
  const FULL_LEVEL = -25;
  const VIOLET = "133, 86, 190";
  const GLOWS = [
    { from: 40, to: 190, x: 52, y: 223, radius: 223, opacity: .28 },
    { from: 190, to: 2100, x: 86, y: 38, radius: 173, opacity: .20 },
    { from: 2100, to: 12000, x: 348, y: 211, radius: 177, opacity: .20 },
  ];

  // A single triangle covers the panel. Keep the original glow coordinates
  // independent of the panel's aspect ratio and device pixel density.
  const VERTEX_SHADER = `#version 300 es
    out vec2 position;
    void main() {
      vec2 uv = vec2(gl_VertexID == 1 ? 2 : 0, gl_VertexID == 2 ? 2 : 0);
      gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
      position = vec2(uv.x, 1.0 - uv.y) * vec2(${WIDTH}, ${HEIGHT});
    }`;

  const FRAGMENT_SHADER = `#version 300 es
    precision highp float;
    in vec2 position;
    uniform vec4 glows[${GLOWS.length}];
    out vec4 color;

    void main() {
      // Combine same-color glows before the single conversion to 8 bits.
      float transmission = 1.0;
      for (int i = 0; i < glows.length(); i++) {
        vec2 delta = position - glows[i].xy;
        float weight = exp2(-dot(delta, delta) * glows[i].z);
        transmission *= 1.0 - glows[i].w * weight;
      }

      // Static interleaved gradient noise. One step in RGB and ten in alpha
      // correspond to about one step each over the dark panel (~25/255).
      float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      vec4 light = vec4(${VIOLET}, 255) * (1.0 - transmission);
      light += noise * vec4(1, 1, 1, 10);
      light.a = max(light.a, light.b); // Keep the brightest channel premultiplied at faint edges.
      color = light / 255.0;
    }`;

  function createShaderPainter(gl) {
    const program = gl.createProgram();
    if (!program) return null;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
      const shader = gl.createShader(type);
      if (!shader) {
        gl.deleteProgram(program);
        return null;
      }
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    const location = gl.getUniformLocation(program, "glows[0]");
    const glows = new Float32Array(GLOWS.flatMap(({ x, y, radius }) => [x, y, FALLOFF / radius ** 2, 0]));
    const { canvas } = gl;
    let currentSize;
    return (bands, size) => {
      // Let the browser scale the previous buffer while the side panels slide.
      if (size && size !== currentSize && (!currentSize || performance.now() >= size.ready)) {
        if (canvas.width !== size.width) canvas.width = size.width;
        if (canvas.height !== size.height) canvas.height = size.height;
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        currentSize = size;
      }
      for (let i = 0; i < bands.length; i++) {
        glows[4 * i + 3] = bands[i].level * GLOWS[i].opacity * GLOW_GAIN;
      }
      gl.uniform4fv(location, glows);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  // Keep the software path small and cache the same Gaussian falloff.
  function createCanvasPainter(canvas) {
    const scale = 1.5;
    canvas.width = WIDTH * scale;
    canvas.height = HEIGHT * scale;
    const options = { colorType: "float16" };
    const context = canvas.getContext("2d", options);
    if (!context) return null;

    // At this smaller resolution the compositor filters neighboring pixels.
    // Start each frame with the same faint dither close to the panel color.
    const tile = new OffscreenCanvas(128, 128);
    const noise = new ImageData(tile.width, tile.height);
    for (let i = 0; i < noise.data.length; i += 4) {
      noise.data.set([26, 24, 39, Math.random() * 255], i);
    }
    tile.getContext("2d").putImageData(noise, 0, 0);
    context.fillStyle = context.createPattern(tile, "repeat");

    const glows = GLOWS.map(({ x, y, radius, opacity }) => {
      const layer = canvas.ownerDocument.createElement("canvas");
      layer.width = canvas.width;
      layer.height = canvas.height;
      const ctx = layer.getContext("2d", options);
      ctx.scale(scale, scale);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 2);
      for (let i = 0; i <= 48; i++) {
        const distance = i / 48;
        const alpha = opacity * GLOW_GAIN * 2 ** (-FALLOFF * (distance * 2) ** 2);
        gradient.addColorStop(distance, `rgba(${VIOLET},${alpha})`);
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      return layer;
    });
    return (bands) => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.globalAlpha = 16 / 255;
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < bands.length; i++) {
        context.globalAlpha = bands[i].level;
        context.drawImage(glows[i], 0, 0);
      }
    };
  }

  class YouGUISpectrumCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      this.draw = null;
      this.analyser = null;
      this.bands = [];
      this.frame = null;
      this.lastFrame = null;
      this.drawFrame = (time) => this.tick(time);
    }

    initPainter() {
      const { canvas } = this;
      const gl = canvas.getContext("webgl2", {
        antialias: false, depth: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true,
      });
      if (!gl) {
        this.draw = createCanvasPainter(canvas);
        return;
      }

      const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
        if (!width || !height) return;
        const scale = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (width * height)));
        this.size = {
          width: Math.round(width * scale),
          height: Math.round(height * scale),
          ready: performance.now() + 100,
        };
      });
      const setup = () => {
        this.draw = createShaderPainter(gl);
        if (this.draw) return;
        // A canvas that already owns a GL context can't switch to 2D.
        observer.disconnect();
        this.canvas = canvas.cloneNode(false);
        canvas.replaceWith(this.canvas);
        this.draw = createCanvasPainter(this.canvas);
      };
      observer.observe(canvas, { box: "device-pixel-content-box" });
      canvas.addEventListener("webglcontextlost", event => event.preventDefault());
      canvas.addEventListener("webglcontextrestored", setup);
      setup();
    }

    setAnalyser(analyser) {
      if (this.analyser === analyser) return;
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
      this.lastFrame = null;
      this.analyser = analyser;
      this.canvas.classList.remove("is-active");
      if (!analyser) return;
      if (!this.draw) this.initPainter();
      if (!this.draw) return;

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
      if (active) this.draw(this.bands, this.size);
    }
  }

  globalThis.YouGUISpectrumCanvas = YouGUISpectrumCanvas;
})();

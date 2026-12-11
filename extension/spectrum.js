(() => {
  "use strict";

  const STORAGE_KEY = "showSpectrum";

  function mount(root) {
    const panel = root.querySelector(".spectrum");
    const toggle = root.querySelector(".spectrum-toggle");
    const settingsDialog = root.querySelector(".settings-dialog");
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const renderer = new globalThis.YouGUISpectrumCanvas(panel.querySelector("canvas"));
    const signal = new globalThis.YouGUISpectrumSignal((analyser) => renderer.setAnalyser(analyser));

    let media = null;
    let enabled = true;
    let settingsReady = false;
    let intersecting = false;

    function refresh() {
      const showing = enabled && settingsReady && intersecting && !settingsDialog.open &&
        document.visibilityState === "visible" && !reduceMotion.matches;
      signal.set(showing ? media : null);
    }

    function show(value) {
      enabled = value;
      panel.hidden = !value;
      toggle.setAttribute("aria-pressed", String(value));
      refresh();
    }

    function motionChanged() {
      toggle.title = reduceMotion.matches
        ? "Реактивный фон · движение ограничено системой"
        : "Реактивный фон";
      refresh();
    }

    new IntersectionObserver(([entry]) => {
      intersecting = entry.intersectionRatio >= 0.15;
      refresh();
    }, { threshold: 0.15 }).observe(panel);

    new MutationObserver(refresh).observe(settingsDialog, { attributeFilter: ["open"] });
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", () => signal.set(null));
    window.addEventListener("pageshow", refresh);
    reduceMotion.addEventListener("change", motionChanged);
    motionChanged();

    toggle.addEventListener("click", () => {
      settingsReady = true;
      show(!enabled);
      chrome.storage.local.set({ [STORAGE_KEY]: enabled }).catch(() => {});
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[STORAGE_KEY]) return;
      settingsReady = true;
      show(changes[STORAGE_KEY].newValue !== false);
    });

    chrome.storage.local.get(STORAGE_KEY).then((storage) => {
      if (settingsReady) return;
      settingsReady = true;
      show(storage[STORAGE_KEY] !== false);
    }).catch(() => {
      settingsReady = true;
      refresh();
    });

    return (playbackMedia) => {
      media = playbackMedia;
      refresh();
    };
  }

  globalThis.YouGUISpectrum = { mount };
})();

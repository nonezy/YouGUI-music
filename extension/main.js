(() => {
  "use strict";

  const VIEW_KEY = "yougui-music.source";
  const THEME_KEY = "yougui-music.theme";
  const GITHUB_URL = "https://github.com/nonezy/YouGUI-music";
  const VERSION = chrome.runtime.getManifest().version;
  const startInSource = new URLSearchParams(location.search).get("yougui") === "official";
  let source = startInSource || sessionStorage.getItem(VIEW_KEY) === "1";
  if (startInSource) sessionStorage.setItem(VIEW_KEY, "1");

  const icons = {
    logo: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.3"/><path d="M12 6a6 6 0 0 1 5.2 3"/>',
    github: '<path fill="currentColor" stroke="none" d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.8-1.33-3.8-1.33-.5-1.3-1.24-1.64-1.24-1.64-1.03-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.64 1.23 3.28.94.1-.73.39-1.23.71-1.51-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.23 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.15a10.7 10.7 0 0 1 5.63 0C16.97 5.1 17.9 5.4 17.9 5.4c.61 1.55.23 2.7.12 2.98.72.79 1.16 1.79 1.16 3.02 0 4.32-2.64 5.26-5.15 5.55.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.78.54A11.25 11.25 0 0 0 12 .75Z"/>',
    music: '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4 4"/>',
    account: '<circle cx="12" cy="8.5" r="3"/><path d="M5.2 20v-1.8a5.1 5.1 0 0 1 5.1-5.1h3.4a5.1 5.1 0 0 1 5.1 5.1V20"/>',
    settings: '<path d="M10 3h4l.5 2.4 1.6.9 2.3-.8 2 3.5-1.8 1.6v2.8l1.8 1.6-2 3.5-2.3-.8-1.6.9-.5 2.4h-4l-.5-2.4-1.6-.9-2.3.8-2-3.5 1.8-1.6v-2.8L3.6 9l2-3.5 2.3.8 1.6-.9z"/><circle cx="12" cy="12" r="3"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.2 6.1M20 5v6h-6"/>',
    mini: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 14.5h17M7.5 17h2"/>',
    expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    queue: '<path d="M4 6h15M4 11h15M4 16h8m3 0 5 3-5 3z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    external: '<path d="M12 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6m-5-8h6v6m0-6-8 8"/>',
    library: '<path d="M4.5 5h3v14h-3zM10.5 5h3v14h-3zM16 6l2.7-.8 4 13-2.7.8z"/>',
    lyrics: '<path d="M9 10V4l11-2v8m-11 0c0 1.1-1.1 2-2.5 2S4 11.1 4 10s1.1-2 2.5-2S9 8.9 9 10Zm11 0c0 1.1-1.1 2-2.5 2s-2.5-.9-2.5-2 1.1-2 2.5-2 2.5.9 2.5 2ZM4 16h16M4 20h12"/>',
    spectrum: '<path d="M4 10v4m4-7v10m4-13v16m4-12v8m4-6v4"/>',
    history: '<path d="M3 12a9 9 0 1 1 2.7 6.4M3 6v6h6m3-4v4l3 2"/>',
    play: '<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 6h2v12H8zm6 0h2v12h-2z" fill="currentColor"/>',
    previous: '<path d="M6 5v14m12-13-9 6 9 6z" fill="currentColor"/>',
    next: '<path d="M18 5v14M6 6l9 6-9 6z" fill="currentColor"/>',
    volume: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4zm12 1 4 4m0-4-4 4"/>',
    repeat: '<path d="m16 3 3 3-3 3M5 11V9a3 3 0 0 1 3-3h11M8 21l-3-3 3-3m11-2v2a3 3 0 0 1-3 3H5"/>',
    shuffle: '<path d="M4 7h3c3 0 4 3 6 6s3 4 6 4h1m-3-3 3 3-3 3M4 17h3c3 0 4-3 6-6s3-4 6-4h1m-3-3 3 3-3 3"/>',
    return: '<path d="m10 6-6 6 6 6m-6-6h16"/>',
  };

  function icon(name) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + "</svg>";
  }

  function button(className, label, name, attributes = "") {
    return '<button class="' + className + '" type="button" aria-label="' + label +
      '" title="' + label + '" ' + attributes + '>' + icon(name) + "</button>";
  }

  function effectRange(name, label, max, valueText) {
    return `<div class="effect-row">
      <label for="audio-${name}">${label}</label><span id="audio-${name}-value" class="effect-value" aria-hidden="true">${valueText}</span>
      <input id="audio-${name}" type="range" min="${-max}" max="${max}" step="1" value="0">
    </div>`;
  }

  const ui = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-icon">${icon("logo")}</span>
          <span>YouGUI-music</span>
        </div>
        <form class="search" role="search">
          <button class="search-go" type="submit" aria-label="Найти музыку" title="Найти музыку">${icon("search")}</button>
          <input type="search" aria-label="Поиск в YouTube Music" placeholder="Поиск в YouTube Music" spellcheck="false" autocomplete="off">
          <kbd aria-hidden="true">Ctrl+K</kbd>
        </form>
        <div class="top-actions">
          <a class="icon-button github-button" href="${GITHUB_URL}" target="_blank" rel="noopener" aria-label="GitHub проекта" title="GitHub проекта">${icon("github")}</a>
          ${button("icon-button account-button", "Аккаунт и история", "account", 'aria-expanded="false" aria-controls="account-menu"')}
          ${button("icon-button settings-button", "Настройки", "settings", 'aria-haspopup="dialog" aria-controls="settings-dialog"')}
          ${button("icon-button mini-button", "Мини-плеер", "mini", 'aria-pressed="false"')}
          ${button("icon-button lyrics-toggle", "Текст песни", "lyrics", 'aria-controls="lyrics-panel" aria-expanded="false" disabled')}
          ${button("icon-button queue-toggle", "Очередь", "queue", 'aria-controls="queue-panel" aria-expanded="false"')}
          <div id="account-menu" class="account-menu panel" hidden>
            <button class="open-account" type="button">${icon("account")} Войти / аккаунт</button>
            <a href="https://music.youtube.com/history?yougui=official" target="_blank" rel="noopener">${icon("history")} История прослушиваний</a>
            <a href="https://myactivity.google.com/activitycontrols/youtube" target="_blank" rel="noopener">${icon("external")} Настройки истории</a>
          </div>
        </div>
      </header>
      <main class="workspace">
        <section class="now panel" aria-labelledby="now-title">
          <div class="spectrum" aria-hidden="true"><canvas></canvas></div>
          <div class="now-head">
            <h1 id="now-title">Сейчас играет</h1>
            <div class="now-actions">
              ${button("icon-button lyrics-jump", "К тексту песни", "lyrics", 'aria-controls="lyrics-panel" hidden')}
              ${button("icon-button spectrum-toggle", "Реактивный фон", "spectrum", 'aria-pressed="true"')}
              ${button("icon-button original-button", "Открыть YouTube Music", "external")}
            </div>
          </div>
          <div class="track">
            <div class="cover">
              <div class="cover-placeholder" aria-hidden="true">
                <img class="nocta-mascot" width="840" height="1120" alt="Нокта" decoding="async" hidden>
                <span class="record"><span class="record-label">${icon("music")}</span></span>
              </div>
            </div>
            <div class="track-meta">
              <h2 class="track-title" dir="auto">Трек не выбран</h2>
              <p class="track-artist" dir="auto">Найдите трек или откройте медиатеку</p>
              <a class="library-link" href="https://music.youtube.com/library">${icon("library")} Медиатека</a>
            </div>
          </div>
          <div class="transport">
            <div class="progress">
              <time class="elapsed">0:00</time>
              <input class="seek" type="range" aria-label="Позиция воспроизведения" min="0" max="1" step="1" value="0" disabled>
              <time class="duration">—</time>
            </div>
            <div class="transport-row">
              <div class="secondary-controls">
                ${button("icon-button shuffle", "Перемешать", "shuffle", "hidden")}
                ${button("icon-button repeat", "Повтор", "repeat", "hidden")}
              </div>
              <div class="playback-controls">
                ${button("icon-button skip-back", "Предыдущий трек", "previous", "disabled")}
                ${button("play", "Воспроизвести", "play", "disabled")}
                ${button("icon-button skip-forward", "Следующий трек", "next", "disabled")}
              </div>
              <div class="volume">
                ${button("icon-button volume-button", "Выключить звук", "volume", "disabled")}
                <input class="volume-range" type="range" aria-label="Громкость" min="0" max="100" step="1" value="100" disabled>
              </div>
            </div>
          </div>
          <p class="transport-status" role="status" hidden></p>
        </section>
        <div class="panel-slot lyrics-slot">
          <section id="lyrics-panel" class="lyrics panel" aria-labelledby="lyrics-title" hidden inert>
            <div class="lyrics-head">
              <h2 id="lyrics-title">Текст песни</h2>
              <div class="lyrics-modes" role="group" aria-labelledby="lyrics-title">
                <button class="lyrics-full" type="button" aria-pressed="true">Весь текст</button>
                <button class="lyrics-timed" type="button" aria-pressed="false" disabled>В такт</button>
              </div>
            </div>
            <div class="lyrics-scroll" tabindex="0">
              <p class="lyrics-text" dir="auto"></p>
              <p class="lyrics-source" dir="auto" hidden></p>
            </div>
            <div class="lyrics-sync" hidden></div>
          </section>
        </div>
        <div class="queue-backdrop" aria-hidden="true"></div>
        <div class="panel-slot queue-slot">
          <aside id="queue-panel" class="queue panel" aria-labelledby="queue-title" inert>
            <div class="queue-head">
              <h2 id="queue-title">Очередь</h2>
              ${button("icon-button queue-shuffle", "Перемешать", "shuffle", "hidden")}
              ${button("icon-button queue-close", "Закрыть очередь", "close")}
            </div>
            <div class="queue-empty">
              <p>Очередь пуста</p>
              <a class="queue-action" href="https://music.youtube.com/">Найти музыку</a>
            </div>
            <div class="queue-scroll" hidden>
              <ol class="queue-list"></ol>
            </div>
          </aside>
        </div>
      </main>
    </div>
    <div class="return-dock" inert>
      <button class="return-button" type="button">${icon("return")} К плееру</button>
    </div>
    <dialog id="settings-dialog" class="settings-dialog" aria-labelledby="settings-title">
      <div class="settings-head">
        <h2 id="settings-title">Настройки</h2>
        ${button("icon-button settings-close", "Закрыть настройки", "close", "autofocus")}
      </div>
      <div class="settings-body">
        <section class="settings-section" aria-labelledby="appearance-title">
          <h3 id="appearance-title">Оформление</h3>
          <select id="player-theme" class="theme-select" aria-labelledby="appearance-title">
            <option value="classic">Тёмная</option>
            <option value="violet">Violet · Liquid Glass</option>
          </select>
        </section>
        <section class="settings-section" aria-labelledby="sound-title">
          <h3 id="sound-title">Звук</h3>
          <label for="audio-output">Аудиовыход</label>
          <div class="output-row">
            <select id="audio-output" aria-describedby="audio-route-status" disabled><option value="">Системный выход</option></select>
            ${button("icon-button audio-refresh", "Обновить аудиовыходы", "refresh")}
          </div>
          <p id="audio-route-status" class="audio-route-status" role="status"></p>
          <div class="audio-section-head">
            <h4>Эффекты</h4>
            <button class="audio-reset" type="button">Сбросить</button>
          </div>
          ${effectRange("bass", "Низкие частоты", 12, "0 дБ")}
          ${effectRange("treble", "Высокие частоты", 12, "0 дБ")}
          ${effectRange("balance", "Баланс", 100, "По центру")}
          <label class="audio-check"><input id="audio-normalize" type="checkbox"><span>Сглаживание громкости</span></label>
          <p class="audio-effect-status" role="status"></p>
        </section>
      </div>
      <footer class="settings-about">
        <p>Версия ${VERSION}</p>
        <a href="${GITHUB_URL}" target="_blank" rel="noopener">${icon("github")} GitHub проекта</a>
      </footer>
    </dialog>
  `;

  function readyForApp() {
    const app = document.querySelector("ytmusic-app");
    if (app) return Promise.resolve(app);
    return new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        const loaded = document.querySelector("ytmusic-app");
        if (!loaded) return;
        observer.disconnect();
        clearTimeout(timeout);
        resolve(loaded);
      });
      observer.observe(document.body, { childList: true, subtree: true });
      const timeout = setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, 12000);
    });
  }

  async function mount() {
    const original = await readyForApp();
    if (!original) return;

    const storage = chrome.storage?.local;
    const [css, saved] = await Promise.all([
      fetch(chrome.runtime.getURL("violet.css")),
      storage?.get(THEME_KEY).catch(() => undefined),
    ]);
    const theme = saved?.[THEME_KEY] === "violet" ? "violet" : "classic";
    if (!css.ok) throw new Error("Не удалось загрузить оформление.");
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(await css.text());

    const host = document.createElement("div");
    host.id = "yougui-music";
    host.lang = "ru";
    host.dataset.theme = theme;
    host.toggleAttribute("data-source", source);
    const root = host.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = ui;
    document.body.append(host);

    const find = (selector) => root.querySelector(selector);
    const spectrum = globalThis.YouGUISpectrum.mount(root);
    const shell = find(".shell");
    const now = find(".now");
    const topbar = find(".topbar");
    const search = find(".search input");
    const playerHeading = find(".track-title");
    const artist = find(".track-artist");
    const cover = find(".cover");
    const mascot = find(".nocta-mascot");
    const record = find(".record");
    const settingsDialog = find(".settings-dialog");
    const settingsButton = find(".settings-button");
    const seek = find(".seek");
    const elapsed = find(".elapsed");
    const duration = find(".duration");
    const play = find(".play");
    const previous = find(".skip-back");
    const next = find(".skip-forward");
    const volume = find(".volume-range");
    const volumeButton = find(".volume-button");
    const shuffle = find(".shuffle");
    const queueShuffle = find(".queue-shuffle");
    const repeat = find(".repeat");
    const queueList = find(".queue-list");
    const queueScroll = find(".queue-scroll");
    const queueEmpty = find(".queue-empty");
    const queueToggle = find(".queue-toggle");
    const queueClose = find(".queue-close");
    const miniButton = find(".mini-button");
    const accountMenu = find(".account-menu");
    const account = find(".account-button");
    const themeSelect = find(".theme-select");
    themeSelect.value = theme;
    const queuePanel = find(".queue");
    const lyricsPanel = find(".lyrics");
    const lyricsScroll = find(".lyrics-scroll");
    const lyricsText = find(".lyrics-text");
    const lyricsSource = find(".lyrics-source");
    const lyricsJump = find(".lyrics-jump");
    const lyricsToggle = find(".lyrics-toggle");
    const lyricsFullButton = find(".lyrics-full");
    const lyricsTimedButton = find(".lyrics-timed");
    const lyricsSync = find(".lyrics-sync");
    const returnDock = find(".return-dock");
    const status = find(".transport-status");
    const wide = matchMedia("(min-width: 1120px) and (aspect-ratio >= 4/3)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const miniElements = [cover, playerHeading, artist, play];
    const fullDetails = [lyricsPanel, queuePanel, find(".progress")];
    const fullControls = root.querySelectorAll(
      ".now-head, .library-link, .secondary-controls, .skip-back, .skip-forward, .volume, .transport-status",
    );
    let queueOpen = wide.matches;
    let mini = false;
    let miniMotion;
    let state;
    let renderedQueue;
    let shuffleMotion;
    let artworkRequest;
    let displayedCover;
    let renderedLyrics;
    let showLyrics = true;
    let timedLyrics = false;
    let lyricLines = [];
    let renderedLyricPhase;
    let previousVolume = 60;
    let seeking = false;
    let originalInert = false;
    let originalOverflow;
    let seekDelay;
    let volumeDelay;
    let lastCondition;
    let sourceFocus;
    let player;

    const bind = (selector, event, handler) => find(selector).addEventListener(event, handler);
    const setText = (element, text) => {
      if (element.textContent !== text) element.textContent = text;
    };
    const setLabel = (element, label) => {
      if (element.getAttribute("aria-label") === label) return;
      element.setAttribute("aria-label", label);
      element.title = label;
    };

    mascot.addEventListener("load", () => {
      mascot.hidden = false;
      record.hidden = true;
    }, { once: true });
    mascot.src = chrome.runtime.getURL("assets/nocta.webp");

    function paintButton(element, name, label) {
      if (element.dataset.icon !== name) {
        element.dataset.icon = name;
        element.innerHTML = icon(name);
      }
      setLabel(element, label);
    }

    function time(value) {
      if (!Number.isFinite(value)) return "—";
      const seconds = Math.floor(Math.max(0, value));
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      return (hours ? hours + ":" + String(minutes % 60).padStart(2, "0") : minutes) +
        ":" + String(seconds % 60).padStart(2, "0");
    }

    function fill(input) {
      input.style.setProperty("--fill", 100 * Number(input.value) / Number(input.max) + "%");
    }

    function safeImage(value) {
      if (!value) return "";
      try {
        const url = new URL(value, location.origin);
        if (url.protocol !== "https:") return "";
        return [".googleusercontent.com", ".ytimg.com", ".ggpht.com", ".gstatic.com", ".youtube.com"]
          .some((domain) => url.hostname.endsWith(domain)) ? url.href : "";
      } catch {
        return "";
      }
    }

    function fadeOutCover() {
      if (!displayedCover) return;
      const previousCover = displayedCover;
      displayedCover = null;
      const opacity = getComputedStyle(previousCover).opacity;
      previousCover.getAnimations().forEach((animation) => animation.cancel());
      const fade = previousCover.animate([{ opacity }, { opacity: 0 }], {
        duration: reducedMotion.matches ? 0 : 210,
        fill: "forwards",
      });
      fade.finished.then(() => previousCover.remove(), () => previousCover.remove());
    }

    async function setCover(value, thumbnail, track) {
      const fallback = safeImage(thumbnail);
      const primary = safeImage(value) || fallback;
      if (artworkRequest?.primary === primary && artworkRequest.fallback === fallback) {
        artworkRequest.track = track;
        return;
      }
      if (!primary || artworkRequest?.track !== track) fadeOutCover();
      const request = { primary, fallback, track };
      artworkRequest = request;

      for (const url of new Set([primary, fallback])) {
        if (!url) continue;
        const image = new Image();
        image.className = "track-cover";
        image.alt = "";
        image.src = url;
        try {
          await image.decode();
        } catch {
          if (request !== artworkRequest) return;
          continue;
        }
        if (request !== artworkRequest) return;
        fadeOutCover();
        displayedCover = image;
        cover.append(image);
        image.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: reducedMotion.matches ? 0 : 260,
          easing: "ease-out",
        });
        return;
      }
      if (request === artworkRequest) fadeOutCover();
    }

    function updateLyricsVisibility() {
      const open = showLyrics && !lyricsToggle.disabled;
      lyricsToggle.setAttribute("aria-expanded", String(open));
      lyricsPanel.hidden = !open;
      lyricsPanel.inert = !open || (queueOpen && !wide.matches);
      lyricsJump.hidden = !open;
      host.toggleAttribute("data-lyrics", open);
    }

    function renderLyrics(lyrics) {
      if (lyrics === renderedLyrics) {
        if (lyrics) renderLyricPhase();
        return;
      }
      renderedLyrics = lyrics;
      const available = Boolean(lyrics?.text.trim());
      if (!available && (lyricsPanel.contains(root.activeElement) ||
          root.activeElement === lyricsJump || root.activeElement === lyricsToggle)) {
        (play.disabled ? search : play).focus({ preventScroll: true });
      }
      lyricsToggle.disabled = !available;
      updateLyricsVisibility();
      // Keep the outgoing text during the closing transition.
      if (!available) return;
      setText(lyricsText, lyrics.text);
      setText(lyricsSource, lyrics.source || "");
      lyricsSource.hidden = !lyricsSource.textContent;
      lyricsScroll.scrollTop = 0;
      lyricLines = (lyrics?.cues || []).map(({ text }) => {
        const line = document.createElement("p");
        line.dir = "auto";
        line.textContent = text;
        return line;
      });
      lyricsSync.replaceChildren(...lyricLines);
      renderLyricsMode();
    }

    function renderLyricsMode() {
      const sync = timedLyrics && lyricLines.length > 0;
      const english = host.lang === "en";
      setText(lyricsFullButton, english ? "Full lyrics" : "Весь текст");
      setText(lyricsTimedButton, english ? "Synced" : "В такт");
      if (!lyricLines.length && root.activeElement === lyricsTimedButton) lyricsFullButton.focus();
      lyricsFullButton.setAttribute("aria-pressed", String(!sync));
      lyricsTimedButton.setAttribute("aria-pressed", String(sync));
      lyricsTimedButton.disabled = !lyricLines.length;
      lyricsScroll.hidden = sync;
      lyricsSync.hidden = !sync;
      renderedLyricPhase = undefined;
      renderLyricPhase();
    }

    function renderLyricPhase() {
      if (lyricsSync.hidden || !state) return;
      const phase = state.lyricPhase;
      if (phase === renderedLyricPhase) return;
      const index = Math.floor((phase - 1) / 2);
      const previous = Math.floor((renderedLyricPhase - 1) / 2);
      const active = phase % 2 === 1;
      if (index !== previous) {
        lyricsSync.toggleAttribute("data-animate",
          !state.lyricsSeeking && !seeking && !seekDelay && index === previous + 1);
      }
      for (const [lineIndex, line] of lyricLines.entries()) {
        const offset = lineIndex - index;
        line.className = offset === 0 ? (active ? "current" : "inactive") :
          (["before", "", "after"][offset + 1] || (offset < 0 ? "off-top" : "off-bottom"));
        line.setAttribute("aria-hidden", String(offset !== 0 || !active));
      }
      renderedLyricPhase = phase;
    }

    function finishShuffle() {
      if (!shuffleMotion) return;
      clearTimeout(shuffleMotion.timer);
      for (const animation of shuffleMotion.animations) animation.cancel();
      shuffleMotion = null;
      queueList.classList.remove("shuffling");
      queueList.inert = false;
      if (queueOpen && !mini && state) renderQueue(state.queue || []);
    }

    function moveShuffleTiles() {
      const motion = shuffleMotion;
      const next = state.queue || [];
      if (next === renderedQueue) {
        motion.timer = setTimeout(finishShuffle, 900);
        return;
      }

      // Match occurrences separately when the same song appears twice.
      const destinations = new Map();
      const key = item => JSON.stringify([item.current, item.title, item.artist]);
      for (let index = next.length - 1; index >= 0; index--) {
        const id = key(next[index]);
        if (!destinations.has(id)) destinations.set(id, []);
        destinations.get(id).push(index);
      }
      const rows = [...queueList.children];
      const slots = rows.map(row => row.offsetTop);
      const offsets = renderedQueue.map((item, index) => {
        const destination = destinations.get(key(item))?.pop();
        // Replacement tracks have no previous slot. Their empty tiles cross
        // the list before the new titles appear.
        const target = destination ?? (item.current ? index : rows.length - 1 - index);
        return slots[Math.min(target, slots.length - 1)] - slots[index];
      });
      const top = queueScroll.scrollTop;
      const bottom = top + queueScroll.clientHeight;
      rows.forEach((row, index) => {
        const delta = offsets[index];
        const from = slots[index];
        if (!delta || Math.min(from, from + delta) > bottom ||
            Math.max(from, from + delta) + row.offsetHeight < top) return;
        const lane = delta < 0 ? 13 : -13;
        motion.animations.push(row.animate([
          { transform: "translate(0,0)" },
          { transform: `translate(${lane}px,${delta * .44}px) scaleX(.95)`, offset: .46 },
          { transform: `translate(0,${delta}px)` },
        ], { duration: 1150, easing: "cubic-bezier(.36,0,.28,1)", fill: "forwards" }));
      });
      motion.moving = true;
      motion.timer = setTimeout(() => {
        if (shuffleMotion !== motion) return;
        for (const animation of motion.animations) animation.cancel();
        motion.revealing = true;
        renderQueue(state.queue || []);
        // Establish the hidden style on the freshly rendered metadata.
        queueList.getBoundingClientRect();
        queueList.classList.remove("shuffling");
        motion.timer = setTimeout(finishShuffle, 263);
      }, 1150);
    }

    function toggleShuffle() {
      if (shuffleMotion) return;
      if (!queueOpen || mini || reducedMotion.matches || renderedQueue?.length < 2) {
        player.toggleShuffle();
        return;
      }
      shuffleMotion = { animations: [], ready: false, moving: false, revealing: false };
      queueList.inert = true;
      queueList.classList.add("shuffling");
      if (!player.toggleShuffle()) {
        finishShuffle();
        return;
      }
      shuffleMotion.timer = setTimeout(() => {
        shuffleMotion.ready = true;
        moveShuffleTiles();
      }, 263);
    }

    function renderQueue(queue) {
      if (queue === renderedQueue) return;
      if (shuffleMotion && !shuffleMotion.revealing) {
        if (shuffleMotion.ready && !shuffleMotion.moving) {
          clearTimeout(shuffleMotion.timer);
          moveShuffleTiles();
        }
        return;
      }
      const previousCurrent = queueList.querySelector('[aria-current="true"]');
      const previousVisible = previousCurrent && previousCurrent.offsetTop < queueScroll.scrollTop + queueScroll.clientHeight &&
        previousCurrent.offsetTop + previousCurrent.offsetHeight > queueScroll.scrollTop;
      renderedQueue = queue;
      queueScroll.hidden = queue.length === 0;
      queueEmpty.hidden = queue.length > 0;

      const active = root.activeElement?.closest(".queue-track");
      const activeIndex = active?.dataset.index;
      const fragment = document.createDocumentFragment();
      queue.forEach((item, index) => {
        const li = document.createElement("li");
        li.className = "queue-item";
        const row = document.createElement("button");
        row.type = "button";
        row.className = "queue-track";
        row.dataset.index = index;
        row.title = [item.title, item.artist].filter(Boolean).join(" · ");
        if (item.current) row.setAttribute("aria-current", "true");

        const thumb = document.createElement("span");
        thumb.className = "queue-thumb";
        const thumbnail = safeImage(item.artwork);
        if (thumbnail) {
          const img = document.createElement("img");
          img.loading = "lazy";
          img.decoding = "async";
          img.alt = "";
          img.addEventListener("error", () => img.remove(), { once: true });
          img.src = thumbnail;
          thumb.append(img);
        }
        thumb.insertAdjacentHTML("afterbegin", icon("music"));

        const info = document.createElement("span");
        info.className = "queue-meta";
        const title = document.createElement("span");
        title.className = "queue-title";
        title.dir = "auto";
        title.textContent = item.title;
        const byline = document.createElement("span");
        byline.className = "queue-artist";
        byline.dir = "auto";
        byline.textContent = item.artist || "";
        info.append(title, byline);
        row.append(thumb, info);
        if (item.current) {
          const indicator = document.createElement("span");
          indicator.className = "queue-current";
          indicator.innerHTML = icon("play");
          row.append(indicator);
        }
        li.append(row);
        fragment.append(li);
      });
      queueList.replaceChildren(fragment);
      const current = queueList.querySelector('[aria-current="true"]');
      if (current) {
        if (!previousCurrent || previousVisible) {
          const top = current.offsetTop;
          const bottom = top + current.offsetHeight;
          const visibleTop = queueScroll.scrollTop;
          const visibleBottom = visibleTop + queueScroll.clientHeight;
          if (top < visibleTop || bottom > visibleBottom) {
            queueScroll.scrollTo({
              top: top < visibleTop ? top - 4 : bottom - queueScroll.clientHeight + 4,
              behavior: previousCurrent && !reducedMotion.matches ? "smooth" : "instant",
            });
          }
        }
      }
      if (activeIndex !== undefined) {
        queueList.querySelector('[data-index="' + activeIndex + '"]')?.focus({ preventScroll: true });
      }
    }

    function updateSpectrum() {
      const visible = !source && !mini && !host.hasAttribute("data-mini-motion") && (!queueOpen || wide.matches);
      const playing = state?.available && !state.paused && !state.buffering && !state.muted && state.volume > 0;
      spectrum(visible && playing && !player.ad ? player.media : null);
    }

    function update(nextState) {
      state = nextState;
      updateSpectrum();
      if (source) return;

      const title = state.title || "Трек не выбран";
      const byline = state.artist || (state.title ? "" : "Найдите трек или откройте медиатеку");
      setText(playerHeading, title);
      playerHeading.title = title;
      setText(artist, byline);
      artist.title = byline;
      setCover(state.artwork, state.thumbnail, state.title + "\n" + state.artist);
      const appTitle = state.title ? state.title + " · YouGUI-music" : "YouGUI-music";
      if (document.title !== appTitle) document.title = appTitle;
      setLabel(account, state.signedIn === false ? "Вход в Google и история Recap" : "Аккаунт и история");

      play.disabled = !state.canToggle;
      previous.disabled = !state.canPrevious;
      next.disabled = !state.canNext;
      paintButton(play, state.paused ? "play" : "pause", state.paused ? "Воспроизвести" : "Пауза");
      const length = state.available ? state.duration : undefined;
      const position = state.available ? state.position || 0 : 0;
      seek.disabled = !state.seekable || !length;
      if (!seeking && !seekDelay) {
        seek.max = Math.ceil(length) || 1;
        seek.value = position;
        fill(seek);
        setText(elapsed, time(position));
      }
      seek.setAttribute("aria-valuetext", elapsed.textContent + " / " + time(length));
      setText(duration, time(length));

      volume.disabled = !state.available;
      volumeButton.disabled = !state.available;
      const muted = state.muted || state.volume === 0;
      if (!volumeDelay) {
        volume.value = !state.available || muted ? 0 : state.volume ?? 100;
        fill(volume);
      }
      if (state.volume > 0 && !state.muted) previousVolume = state.volume;
      volume.setAttribute("aria-valuetext", volume.value + "%");
      paintButton(volumeButton, muted ? "mute" : "volume", muted ? "Включить звук" : "Выключить звук");

      shuffle.hidden = !state.available || state.shuffle == null;
      shuffle.setAttribute("aria-pressed", String(Boolean(state.shuffle)));
      queueShuffle.hidden = shuffle.hidden;
      queueShuffle.setAttribute("aria-pressed", shuffle.getAttribute("aria-pressed"));
      repeat.hidden = !state.available || state.repeat == null;
      repeat.setAttribute("aria-pressed", String(Boolean(state.repeat && state.repeat !== "none")));
      setLabel(repeat, state.repeatLabel || (state.repeat === "one" ? "Повтор трека" : "Повтор"));
      const notice = state.notice || (state.buffering ? "Загрузка…" : "");
      status.toggleAttribute("data-error", state.hasPlaybackError);
      if (lastCondition !== notice) {
        lastCondition = notice;
        status.hidden = !notice;
        setText(status, notice);
      }
      if (mini || !miniMotion) renderLyrics(state.lyrics || null);
      if (queueOpen && !mini) renderQueue(state.queue || []);
    }

    function setQueue(open, focus = true) {
      queueOpen = open;
      if (!open) finishShuffle();
      host.toggleAttribute("data-queue-open", open);
      queueToggle.setAttribute("aria-expanded", String(open));
      const modal = open && !wide.matches;
      if (modal) setMenu(false, false);
      topbar.inert = modal;
      now.inert = modal;
      lyricsPanel.inert = modal || lyricsPanel.hidden;
      queuePanel.inert = !open;
      if (modal) {
        queuePanel.setAttribute("role", "dialog");
        queuePanel.setAttribute("aria-modal", "true");
      } else {
        queuePanel.removeAttribute("role");
        queuePanel.removeAttribute("aria-modal");
      }
      if (open && !mini && state) renderQueue(state.queue || []);
      updateSpectrum();
      if (focus) (modal ? queueClose : queueToggle).focus();
    }

    function miniGeometry(element) {
      const box = element.getBoundingClientRect();
      if (element !== playerHeading && element !== artist) return { box };
      const range = document.createRange();
      range.selectNodeContents(element);
      return { box, text: range.getClientRects()[0] };
    }

    function flip(element, from, to, timing, artworkPath) {
      const useText = from.text?.height && to.text?.height;
      const first = useText ? from.text : from.box;
      const last = useText ? to.text : to.box;
      if (!first.width || !first.height || !last.width || !last.height) return null;
      const scaleY = first.height / last.height;
      const scaleX = useText ? scaleY : first.width / last.width;
      const keyframe = (left, top, sx, sy, offset) => {
        const x = left - to.box.left - (last.left - to.box.left) * sx;
        const y = top - to.box.top - (last.top - to.box.top) * sy;
        return { transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`, offset };
      };
      const frames = [keyframe(first.left, first.top, scaleX, scaleY, 0)];
      if (useText && artworkPath) {
        const { start, end, collapsing } = artworkPath;
        const mix = (a, b, t) => a + (b - a) * t;
        const smooth = (t) => t * t * (3 - 2 * t);
        // Clear the cover horizontally before moving up alongside it, and reverse on expansion.
        for (const t of [.125, .25, .375, .5, .625, .75, .875]) {
          const early = smooth(Math.min(1, 2 * t));
          const late = smooth(Math.max(0, 2 * t - 1));
          const left = mix(start.right, end.right, t) +
            mix(first.left - start.right, last.left - end.right, collapsing ? early : late);
          const top = mix(start.bottom, end.bottom, t) +
            mix(first.top - start.bottom, last.top - end.bottom, collapsing ? late : early);
          frames.push(keyframe(left, top, mix(scaleX, 1, t), mix(scaleY, 1, t), t));
        }
      }
      frames.push({ transform: "none", offset: 1 });
      return element.animate(frames, timing);
    }

    function positionVisual(element, bounds) {
      Object.assign(element.style, {
        left: bounds.left + "px",
        top: bounds.top + "px",
        width: bounds.width + "px",
        height: bounds.height + "px",
      });
    }

    function captureLeavingPanels() {
      const panels = [];
      for (const element of fullDetails) {
        const bounds = element.getBoundingClientRect();
        const { opacity, visibility } = getComputedStyle(element.closest(".panel-slot") || element);
        const { display } = getComputedStyle(element);
        if (!bounds.width || !bounds.height || visibility !== "visible" || Number(opacity) === 0) continue;

        const copy = element.cloneNode(true);
        copy.removeAttribute("id");
        copy.hidden = false;
        copy.querySelectorAll("[id]").forEach((child) => child.removeAttribute("id"));
        copy.classList.add("mini-leaving-panel");
        copy.inert = true;
        copy.setAttribute("aria-hidden", "true");
        copy.style.display = display;
        positionVisual(copy, bounds);
        const scroll = element.querySelector(".lyrics-scroll, .queue-scroll");
        panels.push({ copy, opacity, scrollTop: scroll?.scrollTop });
      }
      return panels;
    }

    function stopMiniMotion() {
      if (!miniMotion) return;
      for (const animation of miniMotion.animations) animation.cancel();
      for (const visual of miniMotion.visuals) visual.remove();
      miniMotion = null;
      host.removeAttribute("data-mini-motion");
    }

    function finishMiniMotion() {
      if (!miniMotion) return;
      stopMiniMotion();
      if (!source && !mini && state) {
        renderLyrics(state.lyrics || null);
        updateSpectrum();
      }
    }

    function setMini(value) {
      if (value === mini) return;
      finishShuffle();
      const animated = !source && !reducedMotion.matches;
      const from = animated && miniElements.map(miniGeometry);
      const fromSurface = animated && (miniMotion?.surface || (mini ? shell : now)).getBoundingClientRect();
      const leaving = animated && value ? captureLeavingPanels() : [];

      stopMiniMotion();
      const timing = { duration: value ? 320 : 380, easing: "cubic-bezier(.22, .76, .23, 1)", fill: "both" };
      if (animated) host.style.setProperty("--mini-travel-duration", timing.duration + "ms");
      host.toggleAttribute("data-mini-motion", animated);
      mini = value;
      host.toggleAttribute("data-mini", value);
      if (value && queueOpen && !wide.matches) setQueue(false, false);
      miniButton.setAttribute("aria-pressed", String(value));
      paintButton(miniButton, value ? "expand" : "mini", value ? "Полный плеер" : "Мини-плеер");
      setPageInteraction();
      player.setLyricsEnabled(!source && !mini);
      if (!value && state) update(player.snapshot());
      else updateSpectrum();
      if (!animated) return;

      const toSurface = (value ? shell : now).getBoundingClientRect();
      const to = miniElements.map(miniGeometry);
      const surface = document.createElement("div");
      surface.className = "mini-motion-surface";
      surface.setAttribute("aria-hidden", "true");
      positionVisual(surface, toSurface);
      shell.before(surface);
      const artworkPath = { start: from[0].box, end: to[0].box, collapsing: value };
      const animations = [
        flip(surface, { box: fromSurface }, { box: toSurface }, timing),
        ...miniElements.map((element, index) => flip(element, from[index], to[index], timing, artworkPath)),
        miniButton.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 150, delay: value ? 70 : 110, easing: "ease-out", fill: "both",
        }),
      ].filter(Boolean);

      for (const { copy, opacity, scrollTop } of leaving) {
        root.append(copy);
        if (scrollTop) copy.querySelector(".lyrics-scroll, .queue-scroll").scrollTop = scrollTop;
        const fade = copy.animate([{ opacity }, { opacity: 0 }], { duration: 125, easing: "ease-out", fill: "forwards" });
        fade.finished.then(() => copy.remove(), () => {});
        animations.push(fade);
      }
      if (!value) {
        for (const detail of [...fullDetails, ...fullControls]) {
          if (detail.inert || !detail.getClientRects().length) continue;
          animations.push(detail.animate([
            { opacity: 0, visibility: "hidden" },
            { opacity: 0, visibility: "hidden", offset: .62 },
            { opacity: 1, visibility: "visible" },
          ], { duration: timing.duration, fill: "both" }));
        }
      }

      const transition = { surface, animations, visuals: [surface, ...leaving.map(({ copy }) => copy)] };
      miniMotion = transition;
      Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (miniMotion === transition) finishMiniMotion();
      });
    }

    function setMenu(open, focus = true) {
      accountMenu.hidden = !open;
      account.setAttribute("aria-expanded", String(open));
      if (focus) (open ? find(".open-account") : account).focus();
    }

    function setPageInteraction() {
      const pageStyle = document.documentElement.style;
      if (source || mini) {
        if (originalInert) original.inert = false;
        originalInert = false;
        if (originalOverflow) {
          pageStyle.setProperty("overflow", ...originalOverflow);
          originalOverflow = null;
        }
      } else {
        if (!original.inert) {
          original.inert = true;
          originalInert = true;
        }
        if (!originalOverflow) {
          originalOverflow = [pageStyle.getPropertyValue("overflow"), pageStyle.getPropertyPriority("overflow")];
          pageStyle.setProperty("overflow", "hidden", "important");
        }
      }
    }

    function setSource(value, remember = true) {
      if (value && !source) {
        finishShuffle();
        sourceFocus = root.activeElement;
        finishMiniMotion();
      }
      source = value;
      if (remember) {
        if (value) sessionStorage.setItem(VIEW_KEY, "1");
        else sessionStorage.removeItem(VIEW_KEY);
      }
      host.toggleAttribute("data-source", value);
      shell.inert = value;
      returnDock.inert = !value;
      setPageInteraction();
      player.setLyricsEnabled(!source && !mini);
      if (value) {
        document.title = "YouTube Music · YouGUI-music";
        setMenu(false, false);
        updateSpectrum();
      } else {
        update(player.snapshot());
      }
    }

    function officialInput(query) {
      const box = original.querySelector("ytmusic-search-box");
      const input = box?.querySelector("input");
      if (!input) return false;
      if (!input.getClientRects().length || !input.offsetWidth) box.querySelector(".search-button button")?.click();
      input.focus();
      if (query) {
        input.value = query;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        for (const type of ["keydown", "keypress", "keyup"]) {
          input.dispatchEvent(new KeyboardEvent(type, {
            key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true,
          }));
        }
      }
      return true;
    }

    function openSearch(query) {
      setSource(true);
      if (!officialInput(query) && query) {
        location.assign("/search?" + new URLSearchParams({ q: query }));
      }
    }

    function openLibrary(event) {
      event.preventDefault();
      setSource(true);
      const link = original.querySelector('a[href="library"], a[href="/library"], a[href="/library/songs"]');
      const guideItems = original.querySelectorAll('ytmusic-guide-entry-renderer[is-primary] [role="link"]');
      const entry = link || Array.from(guideItems).find((item) =>
        /^(Библиотека|Library)$/iu.test(item.querySelector(".title")?.textContent.trim()),
      );
      if (entry) entry.click();
      else if (state.available) window.open("/library?yougui=official", "_blank", "noopener");
      else location.assign("/library");
    }

    function openAccount() {
      setSource(true);
      const avatar = original.querySelector(
        'ytmusic-nav-bar button#avatar-btn, ytmusic-nav-bar button.avatar-button, ytmusic-nav-bar ytmusic-avatar-container button',
      );
      const signIn = original.querySelector('a[href^="https://accounts.google.com/ServiceLogin"]');
      (avatar || signIn)?.click();
    }

    bind(".search", "submit", (event) => {
      event.preventDefault();
      openSearch(search.value.trim());
    });
    bind(".original-button", "click", () => {
      setSource(true);
      find(".return-button").focus();
    });
    bind(".return-button", "click", () => {
      setSource(false);
      const focus = sourceFocus?.getClientRects().length ? sourceFocus : mini ? miniButton : search;
      focus.focus({ preventScroll: true });
    });
    bind(".library-link", "click", openLibrary);
    lyricsFullButton.addEventListener("click", () => {
      timedLyrics = false;
      renderLyricsMode();
    });
    lyricsTimedButton.addEventListener("click", () => {
      timedLyrics = true;
      renderLyricsMode();
    });
    lyricsToggle.addEventListener("click", () => {
      if (lyricsPanel.contains(root.activeElement) || root.activeElement === lyricsJump) {
        lyricsToggle.focus({ preventScroll: true });
      }
      showLyrics = !showLyrics;
      updateLyricsVisibility();
    });
    lyricsJump.addEventListener("click", () => {
      (lyricsSync.hidden ? lyricsScroll : lyricsTimedButton).focus({ preventScroll: true });
      lyricsPanel.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
    });
    bind(".queue-action", "click", (event) => {
      event.preventDefault();
      if (!wide.matches) setQueue(false, false);
      search.focus();
    });
    bind(".account-button", "click", () => setMenu(accountMenu.hidden));
    bind(".open-account", "click", openAccount);
    settingsButton.addEventListener("click", () => {
      if (!settingsDialog.open) settingsDialog.showModal();
    });
    bind(".settings-close", "click", () => settingsDialog.close());
    settingsDialog.addEventListener("close", () => settingsButton.focus());
    themeSelect.addEventListener("change", () => {
      const selected = themeSelect.value;
      host.dataset.theme = selected;
      storage?.set({ [THEME_KEY]: selected }).catch(() => {});
    });
    bind(".mini-button", "pointerdown", (event) => {
      if (miniMotion && event.isPrimary && event.button === 0) miniButton.setPointerCapture(event.pointerId);
    });
    bind(".mini-button", "click", () => setMini(!mini));
    bind(".queue-toggle", "click", () => setQueue(!queueOpen));
    bind(".queue-close", "click", () => setQueue(false));
    bind(".queue-backdrop", "click", () => setQueue(false));
    bind(".play", "click", () => player.toggle());
    bind(".skip-back", "click", () => player.previous());
    bind(".skip-forward", "click", () => player.next());
    bind(".shuffle", "click", toggleShuffle);
    bind(".queue-shuffle", "click", toggleShuffle);
    bind(".repeat", "click", () => player.toggleRepeat());
    bind(".queue-list", "click", (event) => {
      const selected = event.target.closest(".queue-track");
      if (selected) player.selectQueue(Number(selected.dataset.index));
    });

    seek.addEventListener("input", () => {
      seeking = true;
      setText(elapsed, time(Number(seek.value)));
      seek.setAttribute("aria-valuetext", elapsed.textContent + " / " + duration.textContent);
      fill(seek);
    });
    seek.addEventListener("change", () => {
      player.seek(Number(seek.value));
      seeking = false;
      clearTimeout(seekDelay);
      seekDelay = setTimeout(() => {
        seekDelay = null;
        update(player.snapshot());
      }, 300);
    });
    seek.addEventListener("pointercancel", () => {
      seeking = false;
      update(player.snapshot());
    });

    volume.addEventListener("input", () => {
      clearTimeout(volumeDelay);
      fill(volume);
      volume.setAttribute("aria-valuetext", volume.value + "%");
      volumeDelay = setTimeout(() => {
        volumeDelay = null;
        player.setVolume(Number(volume.value));
      }, 70);
    });
    volumeButton.addEventListener("click", () => {
      player.setVolume(state.muted || !state.volume ? previousVolume : 0);
    });

    wide.addEventListener("change", () => setQueue(wide.matches, !source && queuePanel.contains(root.activeElement)));
    window.addEventListener("resize", finishMiniMotion);
    reducedMotion.addEventListener("change", ({ matches }) => {
      if (matches) finishShuffle();
      if (matches) finishMiniMotion();
    });
    document.addEventListener("pointerdown", (event) => {
      if (!accountMenu.hidden && !event.composedPath().includes(accountMenu) && !event.composedPath().includes(account)) {
        setMenu(false, false);
      }
    }, true);
    root.addEventListener("keydown", (event) => event.stopPropagation());
    root.addEventListener("keyup", (event) => event.stopPropagation());
    document.addEventListener("keydown", (event) => {
      if (source || settingsDialog.open || event.isComposing) return;
      if ((event.ctrlKey || event.metaKey) && event.code === "KeyK") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (mini) setMini(false);
        if (queueOpen && !wide.matches) setQueue(false, false);
        search.focus();
      }
      if (event.key === "Escape") {
        if (!accountMenu.hidden) setMenu(false);
        else if (queueOpen && !wide.matches) setQueue(false);
        else if (mini) setMini(false);
      }
    }, true);

    player = new globalThis.YouGUIPlayer(update);
    state = player.snapshot();
    setQueue(queueOpen, false);
    setSource(source, false);
    globalThis.YouGUIAudio.mount(root);
  }

  function launch() {
    mount().catch((error) => console.warn("YouGUI-music:", error));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", launch, { once: true });
  else launch();
})();

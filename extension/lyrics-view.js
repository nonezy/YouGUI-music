(() => {
  "use strict";

  function mount(root, { player, reducedMotion, isModal, isSeeking, focusFallback }) {
    const host = root.host;
    const find = (selector) => root.querySelector(selector);
    const lyricsPanel = find(".lyrics");
    const lyricsScroll = find(".lyrics-scroll");
    const lyricsText = find(".lyrics-text");
    const lyricsSource = find(".lyrics-source");
    const lyricsJump = find(".lyrics-jump");
    const lyricsToggle = find(".lyrics-toggle");
    const lyricsFullButton = find(".lyrics-full");
    const lyricsTimedButton = find(".lyrics-timed");
    const lyricsSync = find(".lyrics-sync");
    let state;
    let renderedLyrics;
    let showLyrics = true;
    let timedLyrics = false;
    let lyricLines = [];
    let renderedLyricPhase;

    function updateLyricsVisibility() {
      const open = showLyrics && !lyricsToggle.disabled;
      lyricsToggle.setAttribute("aria-expanded", String(open));
      lyricsPanel.hidden = !open;
      lyricsPanel.inert = !open || isModal();
      lyricsJump.hidden = !open;
      host.toggleAttribute("data-lyrics", open);
    }

    function renderLyrics(nextState) {
      state = nextState;
      const lyrics = state.lyrics;
      if (lyrics === renderedLyrics) {
        if (lyrics) renderLyricPhase();
        return;
      }
      renderedLyrics = lyrics;
      const available = Boolean(lyrics);
      if (!available && (lyricsPanel.contains(root.activeElement) ||
          root.activeElement === lyricsJump || root.activeElement === lyricsToggle)) {
        focusFallback();
      }
      lyricsToggle.disabled = !available;
      updateLyricsVisibility();
      // Keep the outgoing text during the closing transition.
      if (!available || !showLyrics || !lyrics.text) return;
      lyricsText.textContent = lyrics.text;
      lyricsSource.textContent = lyrics.source || "";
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
      lyricsFullButton.textContent = english ? "Full lyrics" : "Весь текст";
      lyricsTimedButton.textContent = english ? "Synced" : "В такт";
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
      if (!showLyrics || lyricsSync.hidden || !state) return;
      const phase = state.lyricPhase;
      if (phase === renderedLyricPhase) return;
      const index = Math.floor((phase - 1) / 2);
      const previous = Math.floor((renderedLyricPhase - 1) / 2);
      const active = phase % 2 === 1;
      if (index !== previous) {
        lyricsSync.toggleAttribute("data-animate",
          !state.lyricsSeeking && !isSeeking() && index === previous + 1);
      }
      for (const [lineIndex, line] of lyricLines.entries()) {
        const offset = lineIndex - index;
        line.className = offset === 0 ? (active ? "current" : "inactive") :
          (["before", "", "after"][offset + 1] || (offset < 0 ? "off-top" : "off-bottom"));
        line.setAttribute("aria-hidden", String(offset !== 0 || !active));
      }
      renderedLyricPhase = phase;
    }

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
      player.setLyricsVisible(showLyrics);
      updateLyricsVisibility();
    });
    lyricsJump.addEventListener("click", () => {
      (lyricsSync.hidden ? lyricsScroll : lyricsTimedButton).focus({ preventScroll: true });
      lyricsPanel.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
    });

    return renderLyrics;
  }

  globalThis.YouGUILyricsView = { mount };
})();

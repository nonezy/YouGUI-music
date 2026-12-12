(() => {
  "use strict";

  const pending = new Set();
  const mobileCache = new Map();
  let failed;
  let lastResponse;
  let nativeLyrics;
  let lastCues;
  let serializedLyrics;

  function runs(value) {
    if (typeof value?.simpleText === "string") return value.simpleText;
    return value?.runs?.map((run) => run.text).join("") || "";
  }

  function lyricsFrom(response) {
    const contents = response.contents;
    const shelf = contents?.sectionListRenderer?.contents
      ?.find((section) => section.musicDescriptionShelfRenderer)?.musicDescriptionShelfRenderer;
    if (shelf) {
      return { text: runs(shelf.description).trim(), source: runs(shelf.footer).trim() };
    }

    const timed = contents?.elementRenderer?.newElement?.type?.componentType?.model?.timedLyricsModel?.lyricsData;
    const lines = Array.isArray(timed?.timedLyricsData) ? timed.timedLyricsData : [];
    const lyrics = {
      text: lines.map((line) => line?.lyricLine).join("\n").trim(),
      source: typeof timed?.sourceMessage === "string" ? timed.sourceMessage.trim() : "",
    };
    const cues = lines.map((line) => {
      const { startTimeMilliseconds, endTimeMilliseconds } = line?.cueRange ?? {};
      return {
        text: line?.lyricLine,
        start: Number(startTimeMilliseconds ?? NaN),
        end: Number(endTimeMilliseconds ?? NaN),
      };
    });
    if (cues.length && cues.every(({ text, start, end }, index) =>
      typeof text === "string" && Number.isFinite(start) && Number.isFinite(end) &&
      start >= 0 && end > start && (index === 0 || start > cues[index - 1].start))) {
      lyrics.cues = cues;
    }
    return lyrics;
  }

  function mobileCues(id) {
    const cached = mobileCache.get(id);
    if (cached && Date.now() < cached.retryAt) return cached.cues;
    const entry = { cues: null, retryAt: Infinity };
    mobileCache.delete(id);
    mobileCache.set(id, entry);
    if (mobileCache.size > 32) mobileCache.delete(mobileCache.keys().next().value);
    loadMobileCues(id, entry);
    return null;
  }

  async function loadMobileCues(id, entry) {
    try {
      // The web tab already authorized the lyrics. This separate anonymous request only adds timing.
      const response = await fetch("/youtubei/v1/browse?alt=json", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          browseId: id,
          context: { client: { clientName: "ANDROID_MUSIC", clientVersion: "7.21.50" }, user: {} },
        }),
      });
      if (!response.ok) throw new Error("Mobile lyrics unavailable");
      entry.cues = lyricsFrom(await response.json()).cues ?? null;
      if (entry.cues) document.dispatchEvent(new Event("yougui-lyrics-ready"));
    } catch {
      entry.retryAt = Date.now() + 60_000;
    }
  }

  function responseFor(store, id) {
    return store.getState()?.playerPage?.playerPageTabsContent?.[id];
  }

  function loadLyrics(store, tab, id) {
    if (pending.has(id) || (failed?.id === id && Date.now() < failed.retryAt)) return;
    pending.add(id);
    const renderer = document.createElement("ytmusic-tab-renderer");
    renderer.hidden = true;
    renderer.inert = true;
    renderer.style.display = "none";

    function finish() {
      clearTimeout(timeout);
      unsubscribe();
      renderer.remove();
      pending.delete(id);
    }

    const unsubscribe = store.subscribe(() => {
      if (!responseFor(store, id)) return;
      finish();
      document.dispatchEvent(new Event("yougui-lyrics-ready"));
    });
    const timeout = setTimeout(() => {
      failed = { id, retryAt: Date.now() + 30_000 };
      finish();
    }, 12_000);

    // Let YouTube Music load and cache its own tab with the current account and access rules.
    document.body.append(renderer);
    renderer.data = tab;
  }

  function readLyrics({ type, detail: title }) {
    if (typeof title !== "string" || !title) return;
    const page = document.querySelector("ytmusic-player-page");
    const video = document.querySelector("ytmusic-player #movie_player")?.getVideoData?.();
    const watch = page?.watchNextResponse;
    const playerDetails = page?.playerResponse?.videoDetails;
    const videoId = video?.video_id || playerDetails?.videoId;
    if (!videoId || watch?.currentVideoEndpoint?.watchEndpoint?.videoId !== videoId) return;
    if (![video?.title, playerDetails?.title, runs(page.currentItem?.title)].some((value) => value?.trim() === title)) return;

    const tabs = watch.contents?.singleColumnMusicWatchNextResultsRenderer
      ?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs;
    const tab = tabs?.find(({ tabRenderer }) => {
      const endpoint = tabRenderer?.endpoint?.browseEndpoint;
      return endpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType ===
        "MUSIC_PAGE_TYPE_TRACK_LYRICS" || endpoint?.browseId?.startsWith("MPLYt");
    })?.tabRenderer;
    const id = tab?.endpoint?.browseEndpoint?.browseId;
    const store = page.ytmusicReduxBehavior?.store;
    if (!id || !store || !document.body) return;

    const response = responseFor(store, id);
    if (!response) {
      loadLyrics(store, tab, id);
      return;
    }
    const changed = response !== lastResponse;
    if (changed) {
      lastResponse = response;
      nativeLyrics = lyricsFrom(response);
      serializedLyrics = undefined;
    }
    if (type === "yougui-lyrics-probe") {
      // Keep the toggle available without loading mobile timings or sending full lyrics.
      if (nativeLyrics.text) document.dispatchEvent(new CustomEvent("yougui-lyrics-state", { detail: "available" }));
      return;
    }
    const cues = nativeLyrics.cues || (nativeLyrics.text ? mobileCues(id) : null);
    if (serializedLyrics === undefined || cues !== lastCues) {
      lastCues = cues;
      serializedLyrics = nativeLyrics.text
        ? JSON.stringify(cues ? { ...nativeLyrics, cues } : nativeLyrics)
        : "";
    }
    if (serializedLyrics) {
      document.dispatchEvent(new CustomEvent("yougui-lyrics-state", { detail: serializedLyrics }));
    }
  }

  document.addEventListener("yougui-lyrics-read", readLyrics);
  document.addEventListener("yougui-lyrics-probe", readLyrics);
})();

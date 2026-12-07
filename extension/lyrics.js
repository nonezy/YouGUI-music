(() => {
  "use strict";

  const pending = new Set();
  let failed;
  let lastResponse;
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
    return {
      text: timed?.timedLyricsData?.map((line) => line.lyricLine).join("\n").trim() || "",
      source: typeof timed?.sourceMessage === "string" ? timed.sourceMessage.trim() : "",
    };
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

  document.addEventListener("yougui-lyrics-read", ({ detail: title }) => {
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
    if (response !== lastResponse) {
      lastResponse = response;
      const lyrics = lyricsFrom(response);
      serializedLyrics = lyrics.text ? JSON.stringify(lyrics) : "";
    }
    if (serializedLyrics) {
      document.dispatchEvent(new CustomEvent("yougui-lyrics-state", { detail: serializedLyrics }));
    }
  });
})();

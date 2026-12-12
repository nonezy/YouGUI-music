"use strict";

const SITE = "https://music.youtube.com";
const HOST = "io.github.nonezy.yougui_music.audio";
const tabs = new Set();
let native;
let latest;

function sendToTabs(message) {
  for (const tab of tabs) tab.postMessage(message);
}

function connectDeviceHost() {
  if (native) return;
  const port = chrome.runtime.connectNative(HOST);
  native = port;
  port.onMessage.addListener((message) => {
    if (message?.type !== "state") return;
    latest = message;
    sendToTabs(message);
  });
  port.onDisconnect.addListener(() => {
    // Read lastError even when the window closed first, to acknowledge Chromium's error.
    const failed = Boolean(chrome.runtime.lastError);
    if (native !== port) return;
    native = undefined;
    const detail = latest?.ok === false ? latest : undefined;
    latest = undefined;
    if (failed && !detail) {
      sendToTabs({
        type: "state", ok: false,
        error: "Аудиовыход недоступен. Перезапустите YouGUI-music через скрипт запуска.",
      });
    }
  });
}

chrome.runtime.onConnect.addListener((tab) => {
  if (tab.name !== "yougui-audio" || tab.sender?.origin !== SITE || tab.sender.frameId !== 0) return;
  tabs.add(tab);
  if (latest) tab.postMessage(latest);
  tab.onMessage.addListener((message) => {
    if (message?.type === "get") {
      // The Python host publishes once as soon as the connection opens.
      if (native) native.postMessage({ type: "get" });
      else connectDeviceHost();
      return;
    }
    if (message?.type !== "set" || typeof message.device !== "string") return;
    if (!/^[a-zA-Z0-9._:+-]{0,255}$/u.test(message.device)) return;
    connectDeviceHost();
    native.postMessage({ type: "set", device: message.device });
  });
  tab.onDisconnect.addListener(() => {
    tabs.delete(tab);
    if (tabs.size || !native) return;
    const port = native;
    native = undefined;
    latest = undefined;
    port.disconnect();
  });
});

(() => {
  "use strict";

  const EFFECTS_KEY = "audioEffects";
  const neutral = { bass: 0, treble: 0, balance: 0, normalize: false };

  function mount(root) {
    const find = (selector) => root.querySelector(selector);
    const dialog = find(".audio-settings");
    const opener = find(".audio-button");
    const output = find("#audio-output");
    const routeStatus = find(".audio-route-status");
    const effectStatus = find(".audio-effect-status");
    const normalize = find("#audio-normalize");
    const ranges = Object.fromEntries(
      ["bass", "treble", "balance"].map((name) => [name, find("#audio-" + name)]),
    );
    const effects = new globalThis.YouGUIEffects((notice) => {
      effectStatus.textContent = notice;
    });

    let port;
    let latest;
    let edited = false;

    function setRouteStatus(message) {
      if (routeStatus.textContent !== message) routeStatus.textContent = message;
    }

    function renderOutputs(state) {
      latest = state;
      output.disabled = !state.ok;
      if (!state.ok) {
        setRouteStatus(state.error || "Не удалось получить список аудиовыходов");
        return;
      }

      const devices = state.sinks || [];
      const selected = state.selected || "";
      const missingSelection = selected && !devices.some((device) => device.name === selected);
      const signature = JSON.stringify([devices, state.defaultSink, selected]);
      if (output.dataset.devices !== signature) {
        output.dataset.devices = signature;
        const systemName = devices.find((device) => device.name === state.defaultSink)?.label;
        const options = [new Option(systemName ? "Системный · " + systemName : "Системный выход", "")];
        for (const { name, label } of devices) options.push(new Option(label, name));
        if (missingSelection) {
          options.push(new Option("Выбранный выход недоступен", selected));
        }
        output.replaceChildren(...options);
      }
      if (output.value !== selected) output.value = selected;

      const active = (state.active || []).map((name) => devices.find((device) => device.name === name)?.label || name);
      const issue = state.error || (missingSelection ? "Выбранный аудиовыход недоступен." : "");
      const route = active.length ? "Звук направлен на " + active.join(", ") : "";
      setRouteStatus([issue, route].filter(Boolean).join(" ") ||
        (devices.length ? "Ожидание воспроизведения" : "Аудиовыходы не найдены"));
    }

    function send(message) {
      if (!port) {
        const connection = chrome.runtime.connect({ name: "yougui-audio" });
        port = connection;
        connection.onMessage.addListener((reply) => {
          if (reply?.type === "state") renderOutputs(reply);
        });
        connection.onDisconnect.addListener(() => {
          // Reading lastError marks the disconnect as handled.
          const error = chrome.runtime.lastError;
          if (port !== connection) return;
          port = undefined;
          if (error || dialog.open) {
            renderOutputs({ ok: false, error: "Связь с системой звука прервалась. Обновите список выходов." });
          }
        });
      }
      port.postMessage(message);
    }

    function refresh() {
      if (!latest?.ok) setRouteStatus("Поиск аудиовыходов…");
      send({ type: "get" });
    }

    function rangeText(name, value) {
      if (name === "balance") return value < 0 ? Math.abs(value) + "% влево" : value > 0 ? value + "% вправо" : "По центру";
      return (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value) + " дБ";
    }

    function applyEffects() {
      const values = { normalize: normalize.checked };
      for (const [name, input] of Object.entries(ranges)) {
        const value = input.valueAsNumber;
        values[name] = value;
        const text = rangeText(name, value);
        const position = 100 * (value - Number(input.min)) / (Number(input.max) - Number(input.min));
        input.style.setProperty("--effect-start", Math.min(50, position) + "%");
        input.style.setProperty("--effect-end", Math.max(50, position) + "%");
        find("#audio-" + name + "-value").textContent = text;
        input.setAttribute("aria-valuetext", text);
      }
      effects.set(values);
      return values;
    }

    function writeEffects(values) {
      for (const [name, input] of Object.entries(ranges)) input.value = Number(values[name]) || 0;
      normalize.checked = values.normalize === true;
      return applyEffects();
    }

    function saveEffects(values) {
      chrome.storage.local.set({ [EFFECTS_KEY]: values }).catch(() => {});
    }

    for (const input of Object.values(ranges)) {
      input.addEventListener("input", () => {
        edited = true;
        applyEffects();
      });
      input.addEventListener("change", () => saveEffects(applyEffects()));
    }
    normalize.addEventListener("change", () => {
      edited = true;
      saveEffects(applyEffects());
    });
    find(".audio-reset").addEventListener("click", () => {
      edited = true;
      saveEffects(writeEffects(neutral));
    });

    opener.addEventListener("click", () => {
      if (dialog.open) return;
      dialog.showModal();
      refresh();
    });
    find(".audio-close").addEventListener("click", () => dialog.close());
    find(".audio-refresh").addEventListener("click", () => {
      const selected = latest?.selected || "";
      if (latest?.ok && latest.error && (!selected || latest.sinks?.some((sink) => sink.name === selected))) {
        send({ type: "set", device: selected });
      } else {
        refresh();
      }
    });
    dialog.addEventListener("close", () => opener.focus());
    output.addEventListener("change", () => {
      setRouteStatus("Переключение аудиовыхода…");
      send({ type: "set", device: output.value });
    });

    writeEffects(neutral);
    chrome.storage.local.get(EFFECTS_KEY).then((saved) => {
      if (!edited && saved[EFFECTS_KEY]) writeEffects(saved[EFFECTS_KEY]);
    }).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[EFFECTS_KEY]?.newValue) {
        writeEffects(changes[EFFECTS_KEY].newValue);
      }
    });
    refresh();
  }

  globalThis.YouGUIAudio = { mount };
})();

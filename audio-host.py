#!/usr/bin/env python3
"""Chromium native messaging host for this profile's PulseAudio streams."""

import contextlib
import json
import os
import selectors
import shutil
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path


HOST = "io.github.nonezy.yougui_music.audio"
ORIGIN = "chrome-extension://mjdkcopdmaddckbajkboadlpajdcbmkp/"
MESSAGE_SIZE = struct.Struct("=I")
MAX_REQUEST = 16384
PULSE_ENV = dict(os.environ, LC_ALL="C")
ROUTE_RETRY_DELAYS = (0.25, 0.6)


def write_json(path, value):
    encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
    try:
        if path.read_text(encoding="utf-8") == encoded:
            return
    except FileNotFoundError:
        pass
    fd, name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    temporary = Path(name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(encoded)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def register(profile):
    directory = profile / "NativeMessagingHosts"
    directory.mkdir(mode=0o700, exist_ok=True)
    write_json(directory / f"{HOST}.json", {
        "name": HOST,
        "description": "YouGUI-music audio output",
        "path": str(Path(__file__).resolve()),
        "type": "stdio",
        "allowed_origins": [ORIGIN],
    })


def ancestors(pid):
    while pid > 1:
        yield pid
        try:
            stat = Path(f"/proc/{pid}/stat").read_text()
            # The parent PID comes after the process name and state.
            parent = int(stat[stat.rindex(")") + 1:].split()[1])
        except (OSError, ValueError, IndexError):
            break
        if parent == pid:
            break
        pid = parent


def chromium_session():
    launcher = os.environ.get("YOUGUI_BROWSER_PID", "")
    browser = os.getppid()
    # On Linux Chromium starts the native messaging executable itself. The
    # launch marker keeps this tied to our profile even when argv is hidden.
    if launcher.isdecimal() and int(launcher) in ancestors(browser):
        return browser
    return None


def pactl(*args):
    return subprocess.check_output(
        ["pactl", *args], env=PULSE_ENV, text=True, encoding="utf-8",
        stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2,
    ).strip()


def send(state):
    output = json.dumps(state, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(MESSAGE_SIZE.pack(len(output)) + output)
    sys.stdout.buffer.flush()


def error_state(message):
    return {"type": "state", "ok": False, "error": message}


class Outputs:
    def __init__(self, profile, browser):
        self.browser = browser
        self.config = profile / "yougui-audio.json"
        try:
            selected = json.loads(self.config.read_text(encoding="utf-8")).get("output", "")
        except (OSError, ValueError, AttributeError):
            selected = ""
        self.selected = selected if isinstance(selected, str) else ""
        self.last_state = None
        self.destination = None
        self.attempted = {}
        self.retry_at = None

    def publish(self, requested=None, force=False):
        self.retry_at = None
        try:
            state = self.read_state(requested)
        except (OSError, ValueError, KeyError, subprocess.SubprocessError):
            state = error_state("Не удалось получить список аудиовыходов.")
        if force or state != self.last_state:
            send(state)
            self.last_state = state

    def owns_stream(self, stream):
        application = stream.get("properties", {})
        client_pid = application.get("application.process.id", "")
        return str(client_pid).isdigit() and self.browser in ancestors(int(client_pid))

    def route(self, index, destination):
        attempts, previously = self.attempted.get(index, (0, 0))
        if attempts > len(ROUTE_RETRY_DELAYS):
            return False, "Системный микшер перенаправил поток на другой выход."
        now = time.monotonic()
        next_attempt = previously + ROUTE_RETRY_DELAYS[attempts - 1] if attempts else now
        if now < next_attempt:
            self.retry_at = min(self.retry_at, next_attempt) if self.retry_at else next_attempt
            return False, "Переключаю аудиовыход…"

        self.attempted[index] = (attempts + 1, now)
        try:
            pactl("move-sink-input", str(index), destination)
            return True, ""
        except subprocess.SubprocessError:
            if attempts < len(ROUTE_RETRY_DELAYS):
                next_attempt = now + ROUTE_RETRY_DELAYS[attempts]
                self.retry_at = min(self.retry_at, next_attempt) if self.retry_at else next_attempt
            return False, "Не удалось перевести поток на выбранный аудиовыход."

    def read_state(self, requested):
        if not shutil.which("pactl"):
            return error_state("Для выбора аудиовыхода нужен pactl.")

        sinks = json.loads(pactl("--format=json", "list", "sinks"))
        names = {sink["name"] for sink in sinks}
        by_index = {sink["index"]: sink["name"] for sink in sinks}
        default = pactl("get-default-sink")
        streams = json.loads(pactl("--format=json", "list", "sink-inputs"))
        issue = ""
        reapply = False
        if requested is not None:
            if not requested or requested in names:
                write_json(self.config, {"output": requested})
                self.selected = requested
                reapply = True
            else:
                issue = "Этот аудиовыход больше недоступен."

        destination = self.selected if self.selected in names else default
        if reapply or self.destination != destination:
            self.destination = destination
            self.attempted.clear()
        active = set()
        owned = set()
        for stream in streams:
            if not self.owns_stream(stream):
                continue
            index = stream["index"]
            owned.add(index)
            current = by_index.get(stream["sink"], "")
            if destination in names and current != destination:
                # Let a competing mixer finish handling stream startup
                # without fighting it indefinitely over the same stream.
                moved, failure = self.route(index, destination)
                if moved:
                    current = destination
                elif not issue:
                    issue = failure
            if current:
                active.add(current)
        self.attempted = {index: value for index, value in self.attempted.items() if index in owned}

        state = {
            "type": "state", "ok": True, "selected": self.selected,
            "defaultSink": default, "active": sorted(active),
            "sinks": [
                {"name": sink["name"], "label": sink["description"]}
                for sink in sorted(sinks, key=lambda item: (
                    not item["name"].startswith("alsa_output."), item["description"],
                ))
            ],
        }
        if issue:
            state["error"] = issue
        return state


def requests(buffer):
    while len(buffer) >= MESSAGE_SIZE.size:
        length = MESSAGE_SIZE.unpack_from(buffer)[0]
        if not 0 < length <= MAX_REQUEST:
            raise ValueError("invalid message size")
        end = MESSAGE_SIZE.size + length
        if len(buffer) < end:
            return
        request = json.loads(buffer[MESSAGE_SIZE.size:end])
        del buffer[:end]
        if isinstance(request, dict):
            yield request


def subscribe():
    if not shutil.which("pactl"):
        return None
    return subprocess.Popen(
        ["pactl", "subscribe"], env=PULSE_ENV,
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    )


def run(profile, browser):
    outputs = Outputs(profile, browser)
    native_buffer = bytearray()
    events_buffer = b""
    wanted = (b" on sink #", b" on sink-input #", b" on server #")
    pulse = None
    reconnect = time.monotonic()
    refresh = None
    try:
        with selectors.DefaultSelector() as selector:
            selector.register(sys.stdin, selectors.EVENT_READ, "native")
            while True:
                now = time.monotonic()
                if reconnect is not None and now >= reconnect:
                    pulse = subscribe()
                    reconnect = None
                    if pulse is not None:
                        selector.register(pulse.stdout, selectors.EVENT_READ, "pulse")
                    outputs.publish()
                deadlines = [deadline for deadline in (refresh, outputs.retry_at) if deadline is not None]
                if deadlines and now >= min(deadlines):
                    refresh = None
                    outputs.publish()

                deadlines = [deadline for deadline in (refresh, reconnect, outputs.retry_at) if deadline is not None]
                timeout = max(0, min(deadlines) - time.monotonic()) if deadlines else None
                for key, _ in selector.select(timeout):
                    chunk = os.read(key.fd, 16384)
                    if key.data == "native":
                        if not chunk:
                            return
                        native_buffer.extend(chunk)
                        for request in requests(native_buffer):
                            action = request.get("type")
                            if action == "get":
                                outputs.publish(force=True)
                            elif action == "set" and isinstance(request.get("device"), str):
                                outputs.publish(request["device"], force=True)
                    elif not chunk:
                        selector.unregister(key.fileobj)
                        pulse.stdout.close()
                        pulse.wait(timeout=2)
                        pulse = None
                        events_buffer = b""
                        reconnect = time.monotonic() + 3
                    else:
                        *events, events_buffer = (events_buffer + chunk).split(b"\n")
                        if any(marker in event for event in events for marker in wanted):
                            if refresh is None:
                                refresh = time.monotonic() + 0.075
    finally:
        if pulse is not None:
            pulse.terminate()
            with contextlib.suppress(subprocess.TimeoutExpired):
                pulse.wait(timeout=2)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--register":
        register(Path(sys.argv[2]))
        return

    profile = os.environ.get("YOUGUI_PROFILE_DIR", "")
    if sys.argv[1:2] != [ORIGIN] or not profile or not (browser := chromium_session()):
        send(error_state("Не удалось определить текущую сессию YouGUI-music."))
        return
    try:
        run(Path(profile), browser)
    except (BrokenPipeError, ValueError):
        pass


if __name__ == "__main__":
    main()

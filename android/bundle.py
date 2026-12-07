"""Bundle the existing Violet assets for the official YouTube Music page."""

import base64
import json
from pathlib import Path
import sys

extension = Path(__file__).resolve().parents[1] / "extension"
manifest = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))
mascot = base64.b64encode((extension / "assets/nocta.webp").read_bytes()).decode("ascii")
platform = json.dumps({
    "version": manifest["version"] + " Android",
    "stylesheet": (extension / "violet.css").read_text(encoding="utf-8"),
    "mascot": "data:image/webp;base64," + mascot,
})
script_names = ("lyrics.js", "player.js", "main.js")
diagnostics = Path(__file__).with_name("diagnostics.js")
script_paths = (diagnostics, *(extension / name for name in script_names))
scripts = "\n".join(path.read_text(encoding="utf-8") for path in script_paths)
Path(sys.argv[1]).write_text(f"""(() => {{
  if (location.origin !== "https://music.youtube.com" || window.top !== window ||
      globalThis.YouGUIAndroid) return;

  globalThis.YouGUIAndroid = Object.freeze({platform});
{scripts}
}})();
""", encoding="utf-8")

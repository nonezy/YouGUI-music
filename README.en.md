# YouGUI-music

[Русский](README.md) · [Releases](https://github.com/nonezy/YouGUI-music/releases)

A YouTube Music player for Linux with a Violet interface. It runs the official web player in a dedicated Chromium window with its own profile.

With the queue open, Shuffle animates the reorder for about 1.7 seconds. Artwork and labels fade out while the tiles move. In narrow windows, the queue header also includes a Shuffle button.

## Install on Linux

Install Chromium from your distribution's packages and install `curl`, then run the command.

```sh
curl -fsSL https://raw.githubusercontent.com/nonezy/YouGUI-music/main/install.sh | sh
```

On launch, the installed player checks the latest stable GitHub release in the background once a day. It verifies the SHA-256 checksum and applies a newer version on the next full restart. Include the executable `install.sh` beside `yougui-music` in Linux release archives.

The installer checks the archive's checksum and runs under your regular user account. App files go under `${XDG_DATA_HOME:-$HOME/.local/share}/yougui-music`. Open the player from the application menu or use the launcher in `~/.local/bin`.

```sh
yougui-music
```

If your shell cannot find the command, run `~/.local/bin/yougui-music` or add `~/.local/bin` to `PATH`. If Chromium uses a different executable name, set `YOUGUI_CHROMIUM` to its path.

To update, close the YouGUI-music windows and run the install command again. The update keeps your Chromium profile, sign-in, and settings.

## Player

- A 16:9 layout for wide windows. In a portrait window, the player fills the available height and a button opens the queue. Lyrics appear in a separate panel when YouTube Music provides them.
- Mini-player, seeking, and volume controls. The reactive background setting (**Реактивный фон**) responds to the track audio. The effect pauses when playback is paused, in the mini-player, out of view, and when reduced motion is enabled.
- `Ctrl+K` opens search. Search, library, and sign-in use the official interface. **К плееру** takes you back to Violet while playback continues.
- [Nocta](extension/assets/nocta.webp) appears before you select a track and when a track has no artwork.

## Sign-in and listening history

Choose **Войти / аккаунт** in the account menu or run `yougui-music --browser` to open YouTube Music in a regular window. Both modes use the same profile at `${XDG_DATA_HOME:-$HOME/.local/share}/yougui-music/chromium`.

YouTube Music manages your listening history. Sign in to Google and enable YouTube watch history if you want to save your listening activity. YouTube Music decides which plays qualify for Recap. [YouTube Music Recap eligibility](https://support.google.com/youtubemusic/answer/11418178?hl=en)

## Audio settings

Audio settings include bass, treble, stereo balance, and peak compression. Selecting a system audio output additionally requires Python 3.8 or later and `pactl` with JSON support. PulseAudio and PipeWire via `pipewire-pulse` are supported. The launcher registers the component Chromium uses to communicate with the sound system.

The player shows the active audio output next to the device selector. If Easy Effects redirects the stream after you switch outputs, add `io.github.nonezy.yougui_music` to its output stream blocklist.

## Run from source

```sh
git clone https://github.com/nonezy/YouGUI-music.git
cd YouGUI-music
./yougui-music
```

Run `./yougui-music --browser` from the source directory to open a regular window.

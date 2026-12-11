#!/bin/sh
set -eu

fail() {
    printf 'YouGUI-music: %s\n' "$*" >&2
    exit 1
}

case ${HOME:-} in
    /*) ;;
    *) fail 'HOME must be an absolute path.' ;;
esac
case $(uname -s) in
    Linux) ;;
    *) fail 'This installer requires Linux.' ;;
esac

data_home=${XDG_DATA_HOME:-}
case $data_home in
    /*) ;;
    *) data_home=$HOME/.local/share ;;
esac
releases=$data_home/yougui-music/releases
bin_dir=$HOME/.local/bin
apps=$data_home/applications
launcher=$bin_dir/yougui-music
desktop=$apps/io.github.nonezy.yougui_music.desktop
case $launcher in
    *[[:cntrl:]]*) fail 'The launcher path contains a control character.' ;;
esac

if [ -e "$launcher" ] || [ -L "$launcher" ]; then
    case $(readlink -- "$launcher" 2>/dev/null || true) in
        "$releases"/install.*/yougui-music) ;;
        *) fail "An existing command already uses $launcher." ;;
    esac
fi
if [ -e "$desktop" ] || [ -L "$desktop" ]; then
    [ ! -L "$desktop" ] && grep -qx 'X-YouGUIMusic-Installer=true' "$desktop" ||
        fail "An existing desktop entry already uses $desktop."
fi

case ${1:-} in
    --auto)
        # Only the active installed launcher may schedule updates.
        [ "$(readlink -- "$launcher")" = "${0%/*}/yougui-music" ] || exit 0
        stamp=$releases/.update-check
        exec 9>"$releases/.update-lock"
        flock -n 9 || exit 0
        [ -z "$(find "$stamp" -mmin -1440 -print 2>/dev/null || true)" ] || exit 0
        touch "$stamp"
        ;;
    --local|'') ;;
    *) fail 'Unknown install option.' ;;
esac

archive=YouGUI-music-linux.tar.gz
downloads=https://github.com/nonezy/YouGUI-music/releases/latest/download
work=$(mktemp -d)
release=
launch_stage=
desktop_stage=
cleanup() {
    rm -rf -- "$work"
    if [ -n "$release" ] && [ "$(readlink -- "$launcher" 2>/dev/null || true)" != "$release/yougui-music" ]; then
        rm -rf -- "$release"
    fi
    [ -z "$launch_stage" ] || rm -rf -- "$launch_stage"
    [ -z "$desktop_stage" ] || rm -f -- "$desktop_stage"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

if [ "${1:-}" = --local ]; then
    source_dir=$(dirname -- "$(readlink -f -- "$0")")
    tar -czf "$work/$archive" --transform 's,^,YouGUI-music/,' -C "$source_dir" yougui-music audio-host.py extension install.sh
else
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 -o "$work/$archive" "$downloads/$archive" ||
        fail 'Could not download the release archive.'
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 -o "$work/$archive.sha256" "$downloads/$archive.sha256" ||
        fail 'Could not download the release checksum.'
    IFS=' ' read -r expected _ < "$work/$archive.sha256" || fail 'The release checksum is missing.'
    actual=$(sha256sum < "$work/$archive")
    [ "${actual%% *}" = "$expected" ] || fail 'The release archive checksum did not match.'

fi

mkdir -p -- "$releases" "$bin_dir" "$apps"
release=$(mktemp -d "$releases/install.XXXXXXXX")
case $(readlink -f -- "$release") in
    *,*) fail 'Chromium requires an installation path without commas.' ;;
esac
tar --no-same-owner -xzf "$work/$archive" -C "$release" --strip-components=1 ||
    fail 'Could not unpack the release archive.'
[ -x "$release/yougui-music" ] && [ -x "$release/audio-host.py" ] &&
    [ -r "$release/extension/manifest.json" ] || fail 'The release archive is incomplete.'
version=$("$release/yougui-music" --version) || fail 'Could not read the installed version.'

if [ "${1:-}" = --auto ]; then
    installed=$("$launcher" --version)
    newest=$(printf '%s\n' "$installed" "$version" | sort -V | tail -1)
    [ "$newest" != "$installed" ] || exit 0
    [ -x "$release/install.sh" ] || fail 'The release lacks automatic update support.'
fi

launch_stage=$(mktemp -d "$bin_dir/.yougui-music.XXXXXXXX")
desktop_stage=$(mktemp "$apps/.yougui-music.XXXXXXXX")
ln -s -- "$release/yougui-music" "$launch_stage/yougui-music"

# Desktop entries decode string escapes before parsing the quoted Exec argument.
exec_path=$(printf '%s\n' "$launcher" | sed -e 's/["`$\\]/\\&/g' -e 's/\\/\\\\/g' -e 's/%/%%/g')
exec_prefix=
case $launcher in
    *%*) exec_prefix='env ' ;;
esac
cat > "$desktop_stage" <<DESKTOP
[Desktop Entry]
Type=Application
Name=YouGUI-music
Comment=YouTube Music player
Comment[ru]=Плеер YouTube Music
Exec=$exec_prefix"$exec_path"
Icon=multimedia-player
Terminal=false
Categories=AudioVideo;Audio;Player;
X-YouGUIMusic-Installer=true
DESKTOP
chmod 644 "$desktop_stage"

mv -fT -- "$launch_stage/yougui-music" "$launcher"
# Running Chromium instances resolve their extension and native host in the previous release.
release=
mv -fT -- "$desktop_stage" "$desktop"

printf '%s installed. Open it from the application menu or run:\n  %s\n' "$version" '"$HOME/.local/bin/yougui-music"'

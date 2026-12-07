#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [[ -z "$sdk" || ! -d "$sdk" ]]; then
    echo 'Укажите путь к Android SDK в ANDROID_HOME.' >&2
    exit 1
fi
sdk=$(realpath -- "$sdk")
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
javac=${JAVA_HOME:+$JAVA_HOME/bin/}javac
keytool=${JAVA_HOME:+$JAVA_HOME/bin/}keytool
export JAVA_HOME
export PATH="${JAVA_HOME:+$JAVA_HOME/bin:}$PATH"

out="$PWD/build"
mkdir -p "$out"
temp=$(mktemp -d "$out/work.XXXXXX")
trap 'rm -rf -- "$temp"' EXIT
mkdir -p "$temp/assets" "$temp/classes" "$temp/dex"

python3 bundle.py "$temp/assets/violet.js"
"$tools/aapt2" compile --dir res -o "$temp/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml \
    -A "$temp/assets" -o "$temp/base.apk" "$temp/resources.zip"
"$javac" --release 8 -classpath "$platform" -d "$temp/classes" \
    src/io/github/nonezy/yougui_music/android/*.java
mapfile -d '' -t classes < <(find "$temp/classes" -name '*.class' -print0)
"$tools/d8" --min-api 29 --lib "$platform" --output "$temp/dex" "${classes[@]}"
(cd -- "$temp/dex" && zip -q "$temp/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$temp/base.apk" "$temp/aligned.apk"

if [[ ! -f "$out/debug.keystore" ]]; then
    (umask 077; "$keytool" -genkeypair -keystore "$out/debug.keystore" \
        -storepass android -alias androiddebugkey -keypass android -keyalg RSA \
        -keysize 2048 -validity 3650 -dname 'CN=YouGUI-music Experimental,O=Android,C=US')
fi
apk="$out/yougui-music-android-exp.3.apk"
"$tools/apksigner" sign --ks "$out/debug.keystore" --ks-pass pass:android \
    --ks-key-alias androiddebugkey --out "$temp/signed.apk" "$temp/aligned.apk"
"$tools/apksigner" verify "$temp/signed.apk"
"$tools/zipalign" -c 4 "$temp/signed.apk"
mv -f -- "$temp/signed.apk" "$apk"
printf '%s\n' "$apk"

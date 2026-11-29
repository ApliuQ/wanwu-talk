#!/usr/bin/env bash
set -euo pipefail
umask 077

input="${1:?input APK required}"
output="${2:?output APK required}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK location required}}"
tools="$sdk/build-tools/36.0.0"
home="${WANWU_SIGNING_DIR:-$HOME/.wanwu-android-signing}"
mkdir -p "$home" "$(dirname "$output")"
chmod 700 "$home"
if [[ ! -e "$home/wanwu.jks" ]]; then
  openssl rand -hex 24 > "$home/password"
  keytool -genkeypair -keystore "$home/wanwu.jks" -storetype PKCS12 -alias wanwu     -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Wanwu Talk"     -storepass:file "$home/password" -keypass:file "$home/password"
fi
"$tools/zipalign" -P 16 -f 4 "$input" "$home/wanwu-aligned.apk"
"$tools/apksigner" sign --ks "$home/wanwu.jks" --ks-key-alias wanwu --ks-pass "file:$home/password"   --v4-signing-enabled false --out "$output" "$home/wanwu-aligned.apk"
"$tools/apksigner" verify --verbose "$output"

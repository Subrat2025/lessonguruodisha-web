#!/usr/bin/env bash
# Builds the signed Play + Direct apps with Gradle (needed for Google Play Billing).
# Needs: Android SDK (platform 36, build-tools 36) at $ANDROID_HOME or /home/user/android-sdk,
# Gradle 8.14+, and keystore/ (signing key, not in git). Version comes from build-tools/build.py.
set -euo pipefail
cd "$(dirname "$0")/../gradle-build"
SDK="${ANDROID_HOME:-/home/user/android-sdk}"
echo "sdk.dir=$SDK" > local.properties
gradle --no-daemon -q --max-workers=2 assemblePlayRelease bundlePlayRelease assembleDirectRelease bundleDirectRelease
V=$(grep -oP "VERSION_NAME = '\K[^']+" ../build-tools/build.py)
mkdir -p ../dist
cp app/build/outputs/apk/play/release/app-play-release.apk "../dist/LessonGuruOdisha-v$V.apk"
cp app/build/outputs/bundle/playRelease/app-play-release.aab "../dist/LessonGuruOdisha-v$V.aab"
cp app/build/outputs/apk/direct/release/app-direct-release.apk "../dist/LessonGuruOdisha-Direct-v$V.apk"
cp app/build/outputs/bundle/directRelease/app-direct-release.aab "../dist/LessonGuruOdisha-Direct-v$V.aab"
ls -la ../dist | grep "v$V"

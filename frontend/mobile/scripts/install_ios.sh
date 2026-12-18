#!/usr/bin/env bash
# Builds the Release app and installs it on the first connected iPhone.
# The phone must be unlocked and paired with this Mac (cable, or the same Wi-Fi once paired).
# Usage: scripts/install_ios.sh   (from frontend/mobile, or `make install-ios` from the repo root)
# On success it tells phone-installer (github.com/sampocs/phone-installer) which commit the phone has, so manual
# installs count too.
set -euo pipefail

TEAM_ID="3W3H65F89G"
APP_PATH="ios/build/Build/Products/Release-iphoneos/Portfolio.app"

cd "$(dirname "$0")/.."

# CocoaPods crashes with an encoding error under a non-UTF-8 locale, which a launchd job or bare shell can have.
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

# Find the phone first, so a missing device fails before a multi-minute build.
# Xcode 27 lists simulators too and identifies a phone by its UDID (00008160-000C7D343688000A), so keep physical
# devices and accept both ID formats; states are whole words because "unavailable" contains "available".
DEVICE=$(xcrun devicectl list devices --hide-headers | grep -w physical | grep iPhone | grep -wE "connected|available" \
  | grep -oE "[0-9A-F]{8}-[0-9A-F]{16}|[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12}" | head -1 || true)
if [ -z "$DEVICE" ]; then
  echo "No available iPhone found. Unlock it, plug it in, and trust this Mac." >&2
  exit 1
fi

# Install exactly what the lockfile pins, so a new native package (and its config plugin) is never missing.
npm ci --no-audit --no-fund

npx expo prebuild --platform ios --clean

# Prebuild rewrites the npm `ios`/`android` scripts to `expo run:*`; keep the Expo Go ones `make run-app` relies on.
git checkout -- package.json

# Building for the phone itself, not a generic device, lets these flags register a new phone with
# the team and add it to the signing profile; a generic build keeps reusing a profile that lacks it.
xcodebuild \
  -workspace ios/Portfolio.xcworkspace \
  -scheme Portfolio \
  -configuration Release \
  -destination "id=$DEVICE" \
  -derivedDataPath ios/build \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  | tail -20

xcrun devicectl device install app --device "$DEVICE" "$APP_PATH"
echo "Installed Portfolio on $DEVICE"

# Only when phone-installer is set up: a manual install shouldn't create folders on the Mac.
if [ -d "$HOME/.phone-installer/installed" ]; then
  git rev-parse HEAD >"$HOME/.phone-installer/installed/portfolio"
fi

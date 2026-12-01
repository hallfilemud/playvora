#!/usr/bin/env bash
# Build an unsigned Playvora.ipa on your own Mac (needs Xcode + CocoaPods).
# SideStore signs it with your Apple ID when you install it.
#
#   npm run ipa
#
set -euo pipefail
cd "$(dirname "$0")/.."

npm install --legacy-peer-deps
CI=1 npx expo prebuild --platform ios --clean

ARCHIVE="build/Playvora.xcarchive"
rm -rf build && mkdir -p build

xcodebuild \
  -workspace ios/Playvora.xcworkspace \
  -scheme Playvora \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  archive

cd build
mkdir Payload
cp -R Playvora.xcarchive/Products/Applications/Playvora.app Payload/
zip -qry Playvora.ipa Payload
echo
echo "Done: $(pwd)/Playvora.ipa"
echo "AirDrop it to your iPhone, then share it to SideStore."

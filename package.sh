#!/bin/sh
# Builds crunch-list.zip for signing at addons.mozilla.org, without tasks.json.
set -e
cd "$(dirname "$0")/extension"
rm -f ../crunch-list.zip
zip -qX ../crunch-list.zip manifest.json icon.svg lib.js background.js overlay.js list.html list.css dom.js list.js timeline.js
unzip -l ../crunch-list.zip

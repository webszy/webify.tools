#!/bin/sh
# Playwright waits for its stderr pipe to close. On macOS the Chrome updater
# can inherit that pipe and outlive Chrome. Forward diagnostics at browser exit.
set -u
chrome="${CHROME_PATH:-}"
if [ -z "$chrome" ]; then
  for root in /Applications "$HOME/Applications"; do
    chrome="$root/Google Chrome.app/Contents/MacOS/Google Chrome"
    if [ -x "$chrome" ]; then break; fi
  done
fi
if [ ! -x "$chrome" ]; then
  echo "Set CHROME_PATH to the Chrome executable" >&2
  exit 1
fi
log=$(mktemp "${TMPDIR:-/tmp}/webify-chrome.XXXXXXXX") || exit 1
trap 'rm -f "$log"' EXIT
"$chrome" "$@" 2>"$log"
status=$?
cat "$log" >&2
exit "$status"

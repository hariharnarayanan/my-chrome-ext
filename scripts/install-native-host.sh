#!/bin/zsh

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <chrome-extension-id> [host-name]" >&2
  exit 1
fi

EXTENSION_ID="$1"
HOST_NAME="${2:-com.example.gmail_logger}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
HOSTS_DIR="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
MANIFEST_PATH="$HOSTS_DIR/$HOST_NAME.json"
LAUNCHER_PATH="$SCRIPT_DIR/run-native-host.sh"

mkdir -p "$HOSTS_DIR"

cat >"$MANIFEST_PATH" <<EOF
{
  "name": "$HOST_NAME",
  "description": "Logs Gmail messages from the Chrome extension",
  "path": "$LAUNCHER_PATH",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXTENSION_ID/"
  ]
}
EOF

chmod +x "$SCRIPT_DIR/build-native-host.sh" "$SCRIPT_DIR/run-native-host.sh" "$SCRIPT_DIR/install-native-host.sh"

echo "Installed native host manifest at $MANIFEST_PATH"
echo "Allowed origin: chrome-extension://$EXTENSION_ID/"

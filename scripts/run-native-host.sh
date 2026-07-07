#!/bin/zsh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUTPUT_DIR="$REPO_ROOT/native-host/out"
LOG_DIR="$REPO_ROOT/native-host/logs"

mkdir -p "$OUTPUT_DIR" "$LOG_DIR"

if [[ ! -f "$OUTPUT_DIR/com/example/gmaillogger/NativeMessagingHost.class" ]]; then
  "$SCRIPT_DIR/build-native-host.sh" >/dev/null
fi

export GMAIL_LOGGER_PATH="${GMAIL_LOGGER_PATH:-$LOG_DIR/gmail-messages.jsonl}"
cd "$REPO_ROOT"

exec java -cp "$OUTPUT_DIR" com.example.gmaillogger.NativeMessagingHost

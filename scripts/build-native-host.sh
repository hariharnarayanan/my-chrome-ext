#!/bin/zsh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SOURCE_DIR="$REPO_ROOT/native-host/src"
OUTPUT_DIR="$REPO_ROOT/native-host/out"

mkdir -p "$OUTPUT_DIR"

javac \
  -d "$OUTPUT_DIR" \
  "$SOURCE_DIR/com/example/gmaillogger/NativeMessagingHost.java"

echo "Built native host classes in $OUTPUT_DIR"

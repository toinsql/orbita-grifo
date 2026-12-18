#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
VITE_CLIENT=desktop npm run build
cd desktop
cargo build --release "$@"

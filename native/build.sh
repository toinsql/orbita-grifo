#!/bin/bash
set -e
cd "$(dirname "$0")"
SLINT_STYLE=fluent-dark cargo build --release --target x86_64-pc-windows-gnu

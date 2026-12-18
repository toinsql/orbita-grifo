#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
dir=${XDG_DATA_HOME:-"$HOME/.local/share"}/applications
entry="$dir/concordsky.desktop"
case "${1:-install}" in
install)
 mkdir -p "$dir"
 case "$root" in *[!A-Za-z0-9_./\ -]*) echo "Use uma pasta sem caracteres especiais"; exit 1;; esac
 cat > "$entry" <<EOF
[Desktop Entry]
Name=Concord Sky
Type=Application
Exec="$root/Orbita" %u
Icon=$root/runtime/resources/app/icon.png
Terminal=false
MimeType=x-scheme-handler/concordsky;
Categories=Network;Chat;
EOF
 xdg-mime default concordsky.desktop x-scheme-handler/concordsky
 ;;
remove)
 if grep -Fqx "Exec=\"$root/Orbita\" %u" "$entry"; then rm -- "$entry"; fi
 ;;
*) exit 2;;
esac
if command -v update-desktop-database >/dev/null; then update-desktop-database "$dir"; fi

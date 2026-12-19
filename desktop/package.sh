#!/bin/bash
# Run after the two Rust release builds. OUT must be a new directory.
set -eu
cd "$(dirname "$0")"
out=${OUT:?Specify output directory}
mkdir "$out"
out=$(realpath "$out")
version=45.8.2
for os in win32 linux; do
  archive=electron-v$version-$os-x64.zip
  if [ -n "${CACHE:-}" ]; then
    cp "$CACHE/$archive" "$out/"
  else
    curl -fsSL "https://github.com/electron/electron/releases/download/v$version/$archive" -o "$out/$archive"
  fi
  if [ "$os" = win32 ]; then
    checksum=995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3
  else
    checksum=fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3
  fi
  echo "$checksum  $out/$archive" | sha256sum -c -
  app=$out/$os/Orbita
  mkdir -p "$app/runtime/resources/app"
  unzip -q "$out/$archive" -d "$app/runtime" -x resources/default_app.asar
  cp ui/* "$app/runtime/resources/app/"
  python3 music_runtime.py "$app/runtime/resources/app" "$os"
  cp ../GUIA.md "$app/"
  if [ "$os" = win32 ]; then
    mv "$app/runtime/electron.exe" "$app/runtime/OrbitaUI.exe"
    cp target/x86_64-pc-windows-gnu/release/orbita.exe "$app/Orbita.exe"
    cp ../native/target/x86_64-pc-windows-gnu/release/loopback.exe "$app/runtime/"
    cp icon.ico install.nsi "$out/$os/"
  else
    mv "$app/runtime/electron" "$app/runtime/orbita-ui"
    cp protocol.sh "$app/"
    cp target/release/orbita "$app/Orbita"
    chmod +x "$app/Orbita" "$app/runtime/orbita-ui" "$app/runtime/chrome_crashpad_handler"
  fi
done
(cd "$out/linux" && tar -czf ../Orbita-Linux.tar.gz Orbita) &
cd "$out/win32"
zip -q -r ../Orbita-Windows.zip Orbita &
python3 - <<'PY'
from pathlib import Path
root=Path("Orbita")
with open("files.nsh","w") as out:
 for path in sorted(root.rglob("*"),reverse=True):
  op="RMDir" if path.is_dir() else "Delete"
  out.write(op+' "$INSTDIR\\'+str(path.relative_to(root)).replace('/','\\')+'"\n')
PY
makensis -V2 install.nsi
wait

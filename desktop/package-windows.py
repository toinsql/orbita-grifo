"""Stage prebuilt Orbit binaries using verified Electron archives on Windows."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import sys
import tarfile
import zipfile
from music_runtime import stage_music

root = Path(__file__).resolve().parents[1]
cache, out = (Path(arg).resolve() for arg in sys.argv[1:])
out.mkdir(parents=True, exist_ok=False)
archives = {
    "win": "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3",
    "linux": "fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3",
}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def stage(os_name):
    archive = cache / (os_name + ".zip")
    if digest(archive) != archives[os_name]:
        raise ValueError("Incorrect Electron 45.8.2 checksum: " + str(archive))
    folder = out / os_name
    app = folder / "Orbita"
    runtime = app / "runtime"
    with zipfile.ZipFile(archive) as bundle:
        for entry in bundle.infolist():
            if entry.filename != "resources/default_app.asar":
                bundle.extract(entry, runtime)
    shutil.copytree(root / "desktop/ui", runtime / "resources/app")
    stage_music(runtime / "resources/app", os_name=="win")
    shutil.copyfile(root / "GUIA.md", app / "GUIA.md")
    if os_name == "linux":
        (runtime / "electron").rename(runtime / "orbita-ui")
        shutil.copyfile(root / "desktop/protocol.sh", app / "protocol.sh")
        shutil.copyfile(cache / "linux-target/x86_64-unknown-linux-gnu/release/orbita", app / "Orbita")
        return
    (runtime / "electron.exe").rename(runtime / "OrbitaUI.exe")
    shutil.copyfile(cache / "full/release/orbita.exe", app / "Orbita.exe")
    shutil.copyfile(cache / "target/release/loopback.exe", runtime / "loopback.exe")
    with (folder / "files.nsh").open("w", encoding="utf-8") as commands:
        for path in sorted(app.rglob("*"), reverse=True):
            op = "RMDir" if path.is_dir() else "Delete"
            commands.write(op + ' "$INSTDIR\\' + str(path.relative_to(app)) + '"\n')


def installer(source, folder, suffix):
    for name in ["install.nsi", "icon.ico"]:
        shutil.copyfile(root / source / name, folder / name)
    subprocess.run(["makensis.exe", "/V2", "install.nsi"], cwd=folder, check=True)
    (folder / ("Orbita" + suffix + "-Setup.exe")).rename(out / ("Orbit" + suffix + "-Setup.exe"))


def linux_mode(info):
    info.mode = 0o755 if info.isdir() or info.name in {
        "Orbita/Orbita", "Orbita/protocol.sh", "Orbita/runtime/orbita-ui",
        "Orbita/runtime/chrome_crashpad_handler", "Orbita/runtime/chrome-sandbox",
    } else 0o644
    return info


stage("win")
print("Windows staged", flush=True)
stage("linux")
with tarfile.open(out / "Orbit-Linux.tar.gz", "w:gz", compresslevel=4) as bundle:
    bundle.add(out / "linux/Orbita", arcname="Orbita", filter=linux_mode)
lite = out / "lite/target/x86_64-pc-windows-gnu/release"
lite.mkdir(parents=True)
shutil.copyfile(cache / "target/release/orbita-lite.exe", lite / "orbita-lite.exe")
installer("native", out / "lite", "-Lite")
installer("desktop", out / "win", "")
with (out / "SHA256SUMS.txt").open("w", encoding="ascii", newline="\n") as sums:
    for path in sorted(out.glob("Orbit-*")):
        sums.write(f"{digest(path)}  {path.name}\n")
print("Created packages", out)

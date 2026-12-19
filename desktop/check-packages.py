"""Inspect and compare staged installers without changing the installed app."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile

out = Path(sys.argv[1]).resolve()
sevenzip = sys.argv[2] if len(sys.argv) > 2 else "7z.exe"


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def files(folder):
    return {p.relative_to(folder).as_posix(): p for p in folder.rglob("*") if p.is_file()}


def check(values, message):
    if not values:
        raise ValueError(message)


for line in (out / "SHA256SUMS.txt").read_text().splitlines():
    sha, name = line.split("  ")
    check(digest(out / name) == sha, name)

with tempfile.TemporaryDirectory(dir=out) as tmp:
    for edition in ("win", "lite"):
        dest = Path(tmp) / edition
        full = edition == "win"
        exe = out / ("Orbit-Setup.exe" if full else "Orbit-Lite-Setup.exe")
        subprocess.run([sevenzip, "x", "-y", "-o" + str(dest), str(exe)],
                       check=True, stdout=subprocess.DEVNULL)
        if full:
            expected = files(out / "win/Orbita")
        else:
            expected = {"Orbita-Lite.exe": out / "lite/target/x86_64-pc-windows-gnu/release/orbita-lite.exe"}
        for name, path in expected.items():
            check(digest(path) == digest(dest / name), name)
        print(exe.name, len(expected), "files verified", flush=True)

expected = files(out / "linux/Orbita")
executables = {"Orbita", "protocol.sh", "runtime/orbita-ui", "runtime/chrome_crashpad_handler"}
with tarfile.open(out / "Orbit-Linux.tar.gz", "r|gz") as bundle:
    for item in bundle:
        if item.isdir():
            continue
        check(item.isfile() and item.name.startswith("Orbita/"), item.name)
        name = item.name.removeprefix("Orbita/")
        path = expected.pop(name)
        if name in executables:
            check(item.mode == 0o755, name)
            executables.remove(name)
            if name == "protocol.sh":
                check(path.read_bytes().startswith(b"#!/bin/sh\n"), name)
            else:
                with path.open("rb") as f:
                    header = f.read(20)
                check(header[:5] == b"\x7fELF\x02" and header[18:20] == b"\x3e\x00", name)
        with bundle.extractfile(item) as data:
            check(hashlib.file_digest(data, "sha256").hexdigest() == digest(path), name)
check(not expected and not executables, "Missing Linux files")
print("Linux contents, x86-64 ELF headers and executable modes verified")

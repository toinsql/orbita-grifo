"""Bundle the same pinned audio tools as the local web host."""
import hashlib
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path

root=Path(__file__).resolve().parents[1]
python_url="https://www.python.org/ftp/python/3.13.13/python-3.13.13-embed-amd64.zip"
python_sha="8766a8775746235e23cf5aee5027ab1060bb981d93110577adcf3508aa0cbd55"
wheel_sha="76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"

def verify(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
        raise ValueError("Incorrect music dependency checksum: "+str(path))

def stage_music(app, windows):
    for name in ["music.cjs", "music-source.cjs", "music-request.cjs"]:
        shutil.copyfile(root/name,app/name)
    wheel=root/".music/package.zip"
    verify(wheel,wheel_sha)
    shutil.copyfile(wheel,app/"yt-dlp.zip")
    with zipfile.ZipFile(wheel) as package:
        for name in package.namelist():
            if name.endswith("/LICENSE"):
                (app/"yt-dlp-LICENSE.txt").write_bytes(package.read(name))
                break
    if not windows:
        return
    archive=root/".music/python313.zip"
    if not archive.exists():
        with urllib.request.urlopen(python_url,timeout=60) as response:
            archive.write_bytes(response.read())
    verify(archive,python_sha)
    runtime=app/"python"
    with zipfile.ZipFile(archive) as files:
        files.extractall(runtime)
    (runtime/"python313._pth").write_text("python313.zip\n.\n../yt-dlp.zip\n",encoding="ascii")

if __name__=="__main__":
    stage_music(Path(sys.argv[1]),sys.argv[2]=="win32")

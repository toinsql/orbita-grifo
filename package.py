from pathlib import Path
from hashlib import sha256
import shutil, subprocess, zipfile, tempfile, tarfile
out=Path("site")
for platform,checksum in [('win32','995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'),('linux','fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3')]:
    archive='electron-v45.8.2-'+platform+'-x64.zip'
    with tempfile.TemporaryDirectory() as root:
        root=Path(root)
        app=root/'Orbita'
        runtime=app/'runtime'
        f=root/archive
        subprocess.run(['curl','-fsSL','--retry','3','https://github.com/electron/electron/releases/download/v45.8.2/'+archive,'-o',str(f)],check=True)
        if sha256(f.read_bytes()).hexdigest()!=checksum: raise ValueError('Falha na integridade do Electron')
        with zipfile.ZipFile(f) as z:
            for item in z.infolist():
                if item.filename=='resources/default_app.asar':continue
                file=Path(z.extract(item,runtime))
                if file.is_file() and item.external_attr>>16&0o111:file.chmod(0o755)
        shutil.copytree('ui',runtime/'resources/app')
        shutil.copy(out/'GUIA.md',app)
        if platform=='win32':
            (runtime/'electron.exe').rename(runtime/'OrbitaUI.exe')
            shutil.copy('Orbita.exe',app)
            shutil.copy("loopback.exe",runtime)
            shutil.make_archive(str(out/'Orbita-Windows'),'zip',str(root),'Orbita')
        else:
            (runtime/'electron').rename(runtime/'orbita-ui')
            shutil.copy('Orbita',app)
            (app/'Orbita').chmod(0o755)
            with tarfile.open(out/'Orbita-Linux.tar.gz','w:gz',compresslevel=4) as tar:tar.add(app,arcname='Orbita')

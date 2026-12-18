#!/usr/bin/env bash
set -eu
cat parts/installer.* >site/Orbita-Setup.exe
echo 'c8c632ce16242d2de75c267756b45a928022c1a2bd988f2958439c83cc4ba11e  site/Orbita-Setup.exe' | sha256sum -c -
cat parts/v3.* >site/Orbita-Setup-3.0.exe
echo "174684f1be7dbd9c9b2ea4a1b40e6507e82fa385544ba5fc40f0d65d1396de17  site/Orbita-Setup-3.0.exe" | sha256sum -c -
cat parts/sky.* >site/Concord-Sky-Setup.exe
echo "2c0273ad21d00b3589fe14804250d5e172875abdc61ff63c4f2714dc110c621f  site/Concord-Sky-Setup.exe" | sha256sum -c -
python3 package.py
cd site
sha256sum Orbita* Concord* > SHA256SUMS.txt

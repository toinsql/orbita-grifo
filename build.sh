#!/usr/bin/env bash
set -eu
cat parts/installer.* >site/Orbita-Setup.exe
echo 'c8c632ce16242d2de75c267756b45a928022c1a2bd988f2958439c83cc4ba11e  site/Orbita-Setup.exe' | sha256sum -c -
python3 package.py
cd site
sha256sum Orbita* > SHA256SUMS.txt

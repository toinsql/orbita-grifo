#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
root=$PWD
sdk=${ANDROID_WORK:?Informe ANDROID_WORK com as ferramentas do Android}
bt="$sdk/android-15"
lib="$sdk/android-35/android.jar"
mkdir -p phone/out
cd phone/out
work=$(mktemp -d "$PWD/build.XXXXXXXX")
cd "$work"
mkdir -p classes
sed 's/orbitagrifo.cast/orbitagrifo.mobile/g;s/Gere outro código na sala./Tente compartilhar de novo./g;s/Para voltar, gere um novo código./Toque em compartilhar para voltar./g' "$root"/android/Cast.java > Cast.java
java -jar "$sdk"/ecj*.jar -proc:none -nowarn -1.8 -bootclasspath "$lib:$bt/core-lambda-stubs.jar" -classpath "$sdk/okhttp-3.12.13.jar:$sdk/okio-1.17.5.jar" -d classes "$root"/phone/*.java Cast.java
"$bt"/d8 --min-api 29 --lib "$lib" --output . $(find classes -name '*.class') "$sdk"/okhttp*.jar "$sdk"/okio*.jar
"$bt"/aapt package -f -M "$root/phone/AndroidManifest.xml" -S "$root/phone/res" -A "$root/phone/assets" -I "$lib" -F unsigned.apk
zip -q unsigned.apk classes.dex
"$bt"/zipalign -f 4 unsigned.apk aligned.apk
"$bt"/apksigner sign --ks "$sdk/signing.jks" --ks-pass file:"$sdk/pass" --out Orbita.apk aligned.apk
"$bt"/apksigner verify --verbose Orbita.apk
cp Orbita.apk "$root/phone/out/Orbita.apk"

set -eu
sdk="$ANDROID_WORK"
export CP="phone/out/jvm:$sdk/json.jar:$sdk/okhttp-3.12.13.jar:$sdk/okio-1.17.5.jar"
mkdir -p phone/out/jvm
java -jar "$sdk"/ecj*.jar -17 -proc:none -cp "$CP" -d phone/out/jvm phone/RoomLink.java phone/ChatImage.java phone/test/Peer.java
npm run build >phone/out/web.log 2>&1
PORT=3195 node server.cjs &
pid=$!
trap 'kill "$pid"' EXIT
sleep 1
node phone/test/check.mjs

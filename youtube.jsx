import React, { useEffect, useRef } from "react";
import { socket } from "./call";
let ready;
export function YouTube({ media, toast }) {
  const box = useRef();
  useEffect(() => {
    let player,
      interval,
      target = media,
      closed = false,
      last = 0,
      ignore = 0;
    function align() {
      if (!player?.getPlayerState || !player.getVideoData) return;
      const pos =
        target.time +
        (target.playing ? Math.max(0, Date.now() - target.stamp) / 1000 : 0);
      ignore = Date.now() + 800;
      if (Math.abs(player.getCurrentTime() - pos) > 1.5)
        player.seekTo(pos, true);
      if (target.playing) player.playVideo();
      else player.pauseVideo();
      last = pos;
    }
    function receive(v) {
      if (v.video === media.video) {
        target = v;
        align();
      }
    }
    socket.on("sync", receive);
    if (!ready)
      ready = new Promise((resolve) => {
        if (window.YT?.Player) return resolve();
        window.onYouTubeIframeAPIReady = resolve;
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = () => {
          resolve(false);
          ready = null;
        };
        document.head.append(s);
      });
    ready.then((loaded) => {
      if (loaded === false && !closed) {
        box.current.textContent =
          "YouTube indisponível nesta rede. Feche o vídeo e tente novamente.";
        return;
      }
      if (closed) return;
      const node = document.createElement("div");
      box.current.append(node);
      function send(playing) {
        last = player.getCurrentTime();
        socket.emit("sync", { video: media.video, playing, time: last });
      }
      player = new window.YT.Player(node, {
        width: "100%",
        height: "100%",
        videoId: media.video,
        playerVars: { playsinline: 1, origin: location.origin },
        events: {
          onReady() {
            align();
            interval = setInterval(() => {
              const pos = player.getCurrentTime();
              if (
                Math.abs(pos - last) > 2 &&
                Date.now() > ignore &&
                [1, 2].includes(player.getPlayerState())
              )
                send(player.getPlayerState() === 1);
              last = pos;
            }, 500);
          },
          onStateChange({ data }) {
            if (Date.now() > ignore && [1, 2].includes(data)) send(data === 1);
          },
          onError() {
            toast("Vídeo indisponível. Tente outro link do YouTube.");
          },
          onAutoplayBlocked() {
            toast("Toque em reproduzir para iniciar o vídeo.");
          },
        },
      });
    });
    return () => {
      closed = true;
      clearInterval(interval);
      socket.off("sync", receive);
      player?.destroy();
    };
  }, [media.video]);
  return <div className="player" ref={box} />;
}

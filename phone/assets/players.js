// YouTube video and YouTube Music use the visible official player.
function createDeckPlayer(item, origin, notify) {
  let desired,
    player,
    finished = false,
    signature = "",
    lastCommand = 0;
  const timeout = setTimeout(() => notify("slow"), 15000);
  function report() {
    if (!player?.getDuration) return;
    const data = player.getVideoData?.() || {},
      live = !!(
        item.live ||
        data.isLive ||
        (data.isLiveContent && data.isLiveNow)
      );
    const info = {
      live,
      title: data.title || "",
      artist: data.author || "",
      duration: live ? 0 : player.getDuration(),
      rates: live ? [] : player.getAvailablePlaybackRates?.() || [1],
    };
    const key = JSON.stringify(info);
    if (signature !== key) {
      signature = key;
      notify(info);
    }
  }
  function apply() {
    if (!desired || !player?.getCurrentTime) return;
    lastCommand = Date.now();
    const pos = Math.max(
      0,
      desired.time +
        (desired.playing
          ? (Math.max(0, Date.now() - desired.stamp) * (desired.rate || 1)) /
            1000
          : 0),
    );
    if (!desired.live && !item.live && !player.getVideoData?.().isLive) {
      if (Math.abs(pos - player.getCurrentTime()) > 1.25)
        player.seekTo(pos, true);
      if (player.getPlaybackRate?.() !== (desired.rate || 1))
        player.setPlaybackRate?.(desired.rate || 1);
    }
    if (desired.playing) player.playVideo();
    else player.pauseVideo();
  }
  window.onYouTubeIframeAPIReady = () => {
    new YT.Player("provider", {
      width: "100%",
      height: "100%",
      videoId: item.source,
      playerVars: { playsinline: 1, origin, rel: 0 },
      events: {
        onReady: (e) => {
          player = e.target;
          clearTimeout(timeout);
          report();
          apply();
        },
        onError: (e) => {
          clearTimeout(timeout);
          notify(e.data === 101 || e.data === 150 ? "restricted" : "error");
        },
        onAutoplayBlocked: () => notify("blocked"),
        onStateChange: (e) => {
          report();
          if (e.data === 1) notify("playing");
          if (e.data === 0 && desired?.playing && !finished) {
            finished = true;
            notify("end");
          }
        },
      },
    });
  };
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  script.onerror = () => notify("error");
  document.head.append(script);
  return (state) => {
    if (desired && desired.stamp === state.stamp && desired.live === state.live)
      return;
    desired = state;
    apply();
  };
}

const { ipcRenderer } = require("electron");
ipcRenderer.on("line", (_, v) => {
  const c = document.querySelector("canvas")?.getContext("2d");
  if (!c) return;
  if (v === "clear") return c.clearRect(0, 0, 1200, 800);
  c.strokeStyle = ["#ffda4d", "#fb6688", "#75fbdd", "#b8abff", "#fff"][v[4]];
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(v[0] * 1200, v[1] * 800);
  c.lineTo(v[2] * 1200, v[3] * 800);
  c.stroke();
});

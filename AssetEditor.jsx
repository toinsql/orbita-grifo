import { ImageUpload } from "./ImageUpload";
import React, { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
function crop(ctx, img, width, height, x, y, zoom) {
  const size = Math.min(width, height) / zoom;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(
    img,
    ((width - size) * x) / 100,
    ((height - size) * y) / 100,
    size,
    size,
    0,
    0,
    ctx.canvas.width,
    ctx.canvas.height,
  );
}
async function render(file, kind, x, y, zoom) {
  if (!file || file.size > 8 * 1024 * 1024)
    throw Error("Use um arquivo de até 8 MB.");
  const gif = file.type === "image/gif";
  if (kind === "gif" && !gif) throw Error("Escolha um arquivo GIF.");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!gif) {
    const source = await createImageBitmap(file);
    try {
      for (const size of kind === "emoji" ? [112, 80, 56] : [320, 224, 160]) {
        canvas.width = canvas.height = size;
        crop(ctx, source, source.width, source.height, x, y, zoom);
        const url = canvas.toDataURL();
        if (url.length <= 180000) return url;
      }
    } finally {
      source.close();
    }
  } else if (window.ImageDecoder) {
    const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
    const decoder = new ImageDecoder({
      type: file.type,
      data: await file.arrayBuffer(),
    });
    try {
      await decoder.tracks.ready;
      const count = decoder.tracks.selectedTrack.frameCount;
      if (count > 160) throw Error("Escolha um GIF de até 160 quadros.");
      for (const size of kind === "emoji" ? [88, 64, 40] : [160, 104, 72, 48]) {
        const encoder = GIFEncoder();
        canvas.width = canvas.height = size;
        for (let i = 0; i < count; i++) {
          const { image } = await decoder.decode({ frameIndex: i });
          try {
            crop(
              ctx,
              image,
              image.displayWidth,
              image.displayHeight,
              x,
              y,
              zoom,
            );
            const pixels = ctx.getImageData(0, 0, size, size).data;
            const palette = quantize(pixels, 64, {
              format: "rgba4444",
              oneBitAlpha: true,
            });
            const alpha = palette.findIndex((c) => !c[3]);
            encoder.writeFrame(
              applyPalette(pixels, palette, "rgba4444"),
              size,
              size,
              {
                palette,
                transparent: alpha >= 0,
                transparentIndex: Math.max(0, alpha),
                delay: Math.max(20, (image.duration || 100000) / 1000),
                dispose: 2,
              },
            );
          } finally {
            image.close();
          }
          if (encoder.bytesView().length > 134960) break;
          if (i % 5 === 0)
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
        encoder.finish();
        const bytes = encoder.bytes();
        if (bytes.length <= 134960) {
          let raw = "";
          for (let i = 0; i < bytes.length; i += 8192)
            raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
          return "data:image/gif;base64," + btoa(raw);
        }
      }
    } finally {
      decoder.close();
    }
  } else if (file.size <= 134960 && zoom === 1 && x === 50 && y === 50) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(Error("Falha ao ler o GIF."));
      r.readAsDataURL(file);
    });
  }
  throw Error(
    "A imagem ficou grande demais. Escolha um GIF menor ou uma imagem mais simples.",
  );
}
export function AssetEditor({ h, busy, save }) {
  const [kind, K] = useState("emoji"),
    [name, N] = useState(""),
    [pack, P] = useState("Principal"),
    [file, F] = useState(),
    [url, U] = useState(""),
    [error, E] = useState(""),
    [processing, B] = useState(false),
    [remove, R] = useState(""),
    [zoom, Z] = useState(1),
    [x, X] = useState(50),
    [y, Y] = useState(50);
  useEffect(() => {
    if (!file) {
      U("");
      return;
    }
    const src = URL.createObjectURL(file);
    U(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const packs = [...new Set(h.assets.map((a) => a.pack))];
  return (
    <>
      <p>
        Adicione emojis, figurinhas e GIFs aos pacotes deste servidor. Todos os
        membros poderão usá-los.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();

          E("");
          B(true);
          try {
            const data = await render(file, kind, x, y, zoom);
            if (await save({ op: "addAsset", name, pack, kind, data })) {
              F(null);
              N("");
            }
          } catch (err) {
            E(err.message || "Não foi possível abrir a imagem.");
          } finally {
            B(false);
          }
        }}
      >
        <fieldset className="asset-form" disabled={busy || processing}>
          <div className="gov-columns">
            <label>
              Tipo
              <select
                value={kind}
                onChange={(e) => {
                  K(e.target.value);
                  if (e.target.value === "gif" && file?.type !== "image/gif")
                    F(null);
                }}
              >
                <option value="emoji">Emoji</option>
                <option value="sticker">Figurinha</option>
                <option value="gif">GIF</option>
              </select>
            </label>
            <label>
              Pacote
              <input
                list="sky-packs"
                value={pack}
                required
                maxLength={32}
                onChange={(e) => P(e.target.value)}
              />
            </label>
          </div>
          <datalist id="sky-packs">
            {packs.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </datalist>
          <label>
            Nome curto
            <input
              value={name}
              required
              pattern="[a-z0-9_]{2,28}"
              title="Use letras minúsculas sem acentos, números ou sublinhado"
              placeholder="bom_dia"
              maxLength={28}
              onChange={(e) => N(e.target.value.toLowerCase())}
            />
          </label>
          <ImageUpload
            large
            label="Arraste uma imagem aqui"
            hint={
              kind === "gif"
                ? "GIF animado de até 8 MB"
                : "PNG, JPG, WebP ou GIF de até 8 MB"
            }
            accept={
              kind === "gif"
                ? "image/gif"
                : "image/png,image/jpeg,image/webp,image/gif"
            }
            preview={url}
            fileName={file?.name}
            disabled={busy || processing}
            choose={(next) => {
              if (
                next.size > 8388608 ||
                !(kind === "gif"
                  ? next.type === "image/gif"
                  : /^image\/(png|jpeg|webp|gif)$/.test(next.type))
              ) {
                E("Confira o formato e o limite de 8 MB.");
                return;
              }
              F(next);
              X(50);
              Y(50);
              Z(1);
              E("");
            }}
          />
          {url && (
            <div className="asset-crop">
              <div>
                <img
                  src={url}
                  alt="Prévia do recorte"
                  style={{
                    objectPosition: x + "% " + y + "%",
                    transformOrigin: x + "% " + y + "%",
                    transform: "scale(" + zoom + ")",
                  }}
                />
              </div>
              <div>
                {[
                  ["Zoom", zoom, Z, 1, 4, 0.1],
                  ["Horizontal", x, X, 0, 100, 1],
                  ["Vertical", y, Y, 0, 100, 1],
                ].map(([label, v, set, min, max, step]) => (
                  <label key={label}>
                    {label}
                    <input
                      type="range"
                      {...{ min, max, step }}
                      value={v}
                      onChange={(e) => set(+e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
          <button
            className="primary"
            disabled={!name.trim() || !pack.trim() || !file}
          >
            {processing ? "Processando…" : "Adicionar ao pacote"}
          </button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </form>
      <h3>Pacotes · {h.assets.length} de 80 itens</h3>
      {!packs.length && <p>Adicione a primeira imagem para criar um pacote.</p>}
      {packs.map((p) => (
        <section key={p}>
          <h4>{p}</h4>
          {h.assets
            .filter((a) => a.pack === p)
            .map((a) => (
              <div className="asset-row" key={a.id}>
                <img
                  src={a.data}
                  alt={
                    a.kind === "emoji"
                      ? "Emoji"
                      : a.kind === "gif"
                        ? "GIF"
                        : "Figurinha"
                  }
                />
                <b>:{a.name}:</b>
                {a.id === remove ? (
                  <>
                    <button disabled={busy} onClick={() => R("")}>
                      Cancelar
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => save({ op: "removeAsset", id: a.id })}
                    >
                      Remover
                    </button>
                  </>
                ) : (
                  <button
                    aria-label={"Remover " + a.name}
                    onClick={() => R(a.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
        </section>
      ))}
    </>
  );
}

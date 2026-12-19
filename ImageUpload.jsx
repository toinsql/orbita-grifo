import React, { useId, useRef, useState } from "react";
import { ImagePlus, RefreshCw, UploadCloud } from "lucide-react";
import "./image-upload.css";

export function ImageUpload({
  label,
  accept = "image/jpeg,image/png,image/webp",
  hint,
  preview,
  fileName,
  choose,
  disabled = false,
  large = false,
}) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const help = useId();
  function take(file) {
    setDrag(false);
    if (file && !disabled) choose(file);
  }
  return (
    <div className={"sky-upload" + (large ? " large" : "")}>
      <input
        type="file"
        hidden
        aria-label={label}
        accept={accept}
        ref={input}
        disabled={disabled}
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className={"image-drop" + (drag ? " dragging" : "")}
        disabled={disabled}
        aria-describedby={help}
        onClick={() => input.current.click()}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          take(e.dataTransfer.files?.[0]);
        }}
      >
        {preview ? (
          <img alt="" src={preview} />
        ) : drag ? (
          <UploadCloud />
        ) : (
          <ImagePlus />
        )}
        <span>
          <strong>
            {drag
              ? "Solte a imagem aqui"
              : fileName ||
                (large ? (
                  <>
                    <span className="upload-pointer">{label}</span>
                    <span className="upload-touch">Imagem do pacote</span>
                  </>
                ) : (
                  label
                ))}
          </strong>
          <small id={help}>{hint}</small>
        </span>
        <span className="upload-action">
          {preview ? (
            <>
              <RefreshCw />
              Trocar
            </>
          ) : large ? (
            "Selecionar imagem"
          ) : (
            "Selecionar"
          )}
        </span>
      </button>
    </div>
  );
}

import React, { useState } from "react";
const shirts = [
  "#966ced",
  "#e44e59",
  "#30aa92",
  "#4f86db",
  "#ffb444",
  "#32344b",
];
export function Human({
  p,
  dir = p.pos?.dir ?? 3,
  head = false,
  walking = false,
}) {
  const x = (((p.avatar || 0) * 8 + dir) * 100) / 47,
    y = (((p.hat || 0) * 6 + (p.shirt || 0)) * 100) / 23;
  return (
    <div
      className={
        "human " + (head ? "portrait" : "") + (walking ? " moving" : "")
      }
      aria-hidden="true"
    >
      <div style={{ backgroundPosition: x + "% " + y + "%" }} />
    </div>
  );
}
export function Wardrobe({ avatar, shirt, hat, wear, accessory }) {
  const [dir, turn] = useState(3);
  return (
    <div className="wardrobe">
      <button
        type="button"
        aria-label="Girar personagem"
        onClick={() => turn((dir + 1) % 8)}
      >
        <Human dir={dir} p={{ avatar, shirt, hat }} />
      </button>
      <div>
        Moletom
        <div className="swatches">
          {shirts.map((v, i) => (
            <button
              type="button"
              title={"Moletom " + (i + 1)}
              key={i}
              style={{
                background: v,
                outline: i === shirt ? "2px solid white" : "",
              }}
              onClick={() => wear(i)}
            />
          ))}
        </div>
        <select
          aria-label="Acessório"
          value={hat}
          onChange={(e) => accessory(+e.target.value)}
        >
          {["Sem acessório", "Boné", "Fone", "Óculos"].map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

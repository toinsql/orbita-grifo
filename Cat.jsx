import React from "react";
export const coats = [
  "#baa0fa",
  "#ffac65",
  "#9bdeb7",
  "#ff9db8",
  "#8fbff9",
  "#ffe98a",
];
const shirts = [
  "#8c69ec",
  "#ea6178",
  "#3eac92",
  "#648eca",
  "#ef9c40",
  "#3e435c",
];
const outline = "#231d39",
  cream = "#fff0d8";
export function Cat({ p, dir = p.pos?.dir ?? 4, head = false }) {
  const side = Math.min(dir, 8 - dir),
    back = side <= 1,
    profile = side === 2,
    angle = side === 1 || side === 3;
  const fur = coats[p.avatar] || coats[0],
    shirt = shirts[p.shirt] || shirts[0],
    hat = p.hat || 0;
  const rect = (x, y, w, h, fill) => (
    <rect {...{ x, y, width: w, height: h, fill }} />
  );
  const eye = (x) => (
    <>
      {rect(x, 14, 3, 4, outline)}
      {rect(x + 1, 14, 1, 1, "#fff")}
    </>
  );
  const leg = (x) => (
    <g className="paw">
      {rect(x, 31, 6, 8, outline)}
      {rect(x + 1, 32, 4, 5, "#555475")}
      {rect(x - 1, 37, 7, 4, outline)}
      {rect(x, 38, 5, 2, cream)}
    </g>
  );
  return (
    <svg
      className={"cat " + (head ? "head" : "")}
      viewBox={head ? "0 0 32 24" : "0 0 32 42"}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g transform={dir > 4 ? "translate(32 0) scale(-1 1)" : undefined}>
        {!head && (
          <>
            <path
              d="M12 32H6v-2H4v-6H1v8h2v3h4v1h5"
              fill={fur}
              stroke={outline}
              strokeWidth="2"
            />
            {rect(1, 25, 3, 3, cream)}
            {leg(profile ? 12 : 10)}
            {leg(profile ? 15 : 17)}
            {rect(9, 22, 14, 12, outline)}
            {rect(10, 23, 12, 10, shirt)}
            {rect(10, 31, 12, 2, "#22133855")}
            {rect(7, 24, 4, 8, outline)}
            {rect(8, 25, 3, 5, shirt)}
            {rect(8, 30, 2, 2, fur)}
            {!profile && (
              <>
                {rect(21, 24, 4, 8, outline)}
                {rect(21, 25, 3, 5, shirt)}
                {rect(22, 30, 2, 2, fur)}
              </>
            )}
            {rect(10, 23, 12, 2, cream)}
            {rect(11, 25, 10, 1, "#21183c55")}
            {back ? (
              rect(12, 26, 8, 4, "#19122e44")
            ) : (
              <path fill="#fff1af" d="M16 26h2v1h2v2h-2v2h-2v-2h-2v-2h2z" />
            )}
          </>
        )}
        <g transform={profile ? "translate(2 0) scale(.91 1)" : undefined}>
          <path
            d="M4 3h3v2h3v2h3v1h6V7h3V5h3V3h3v10h2v7h-3v2h-4v2H9v-2H5v-2H2v-7h2Z"
            stroke={outline}
            strokeWidth="2"
            fill={fur}
          />
          <path
            d="M3 18h3v2h20v-2h3v2h-3v2h-4v1H10v-1H6v-2H3Z"
            fill="#36235040"
          />
          {!back && (
            <>
              {!profile && <path d="M6 7h2v2h2v2H6Z" fill="#ec738c" />}
              <path d="M26 7h-2v2h-2v2h4Z" fill="#ec738c" />
            </>
          )}
          <path d="M11 8h2v4h-2zm4 0h3v6h-3zm5 0h2v4h-2z" fill="#62355048" />
          {back ? (
            <path
              d="M5 14h4v2H5zm0 3h3v1H5zm18-3h4v2h-4zm1 3h3v1h-3z"
              fill="#41204055"
            />
          ) : (
            <g transform={"translate(" + (profile ? 9 : angle ? 4 : 0) + " 0)"}>
              {rect(11, 18, 10, 3, cream)}
              {rect(13, 17, 6, 5, cream)}
              {eye(8)}
              {!profile && eye(21)}
              {rect(15, 17, 2, 2, outline)}
              {rect(5, 18, 4, 1, "#ec738c")}
              {!profile && rect(23, 18, 4, 1, "#ec738c")}
              {rect(13, 20, 2, 1, "#a66164")}
              {rect(17, 20, 2, 1, "#a66164")}
            </g>
          )}
          {hat === 1 && (
            <>
              <path
                d="M7 9V5h4V3h10v2h4v4h3v3H5V9Z"
                fill={shirt}
                stroke={outline}
                strokeWidth="2"
              />
              {rect(6, 9, 21, 2, cream)}
              {rect(14, 0, 5, 4, cream)}
            </>
          )}
          {hat === 2 && (
            <>
              <path
                d="M4 15V9h3V6h18v3h3v6"
                stroke={outline}
                strokeWidth="3"
                fill="none"
              />
              {[2, 25].map((x) => (
                <g key={x}>
                  {rect(x, 12, 6, 8, outline)}
                  {rect(x + 1, 13, 4, 6, shirt)}
                  {rect(x + 2, 14, 2, 3, "#82fff2")}
                </g>
              ))}
            </>
          )}
          {hat === 3 && (
            <path
              d="M9 11V4l4 3 3-5 3 5 4-3v7Z"
              fill="#ffdb67"
              stroke="#a65a34"
              strokeWidth="1.5"
            />
          )}
        </g>
      </g>
    </svg>
  );
}
export function Wardrobe({ avatar, shirt, hat, wear, accessory }) {
  return (
    <div className="wardrobe">
      <Cat p={{ avatar, shirt, hat }} />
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
          {["Sem acessório", "Gorro", "Fone", "Coroa"].map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

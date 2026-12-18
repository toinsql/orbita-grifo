import React from "react";
export function Loft({ furniture }) {
  return (
    <svg
      className="loft"
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#262055" />
          <stop offset=".7" stopColor="#b15d9f" />
          <stop offset="1" stopColor="#ffaa87" />
        </linearGradient>
        <g id="night">
          <rect
            width="150"
            height="145"
            rx="4"
            fill="#241c36"
            stroke="#b67b87"
            strokeWidth="5"
          />
          <rect x="8" y="8" width="134" height="130" fill="url(#glass)" />
          <circle cx="92" cy="44" r="20" fill="#ffddac" />
          <circle cx="99" cy="37" r="16" fill="#684182" />
          {Array.from({ length: 9 }, (_, i) => (
            <g
              key={i}
              transform={
                "translate(" + (i * 14 + 9) + " " + (74 + ((i * 73) % 41)) + ")"
              }
            >
              <rect width="18" height={63 - ((i * 73) % 41)} fill="#2e2556" />
              <path
                stroke={i % 2 ? "#ffac98" : "#89a3ff"}
                strokeWidth="4"
                d="M3 8h4m4 0h4M3 16h4m4 0h4"
              />
            </g>
          ))}
          <path d="M75 5v136M5 65h140" stroke="#38283e" strokeWidth="6" />
          <rect x="-5" y="141" width="160" height="8" fill="#c98880" />
        </g>
      </defs>
      <path fill="#241d34" d="M20 573 500 211 980 573v45L500 984 20 618Z" />
      {[-1, 1].map((side) => (
        <g key={side} transform={"matrix(" + side + " .76 0 1 500 8)"}>
          <rect
            width="480"
            height="200"
            fill={side === 1 ? "#553952" : "#6f485b"}
            stroke="#281c40"
            strokeWidth="6"
          />
          {Array.from({ length: 22 }, (_, i) => (
            <rect
              key={i}
              x={i * 22}
              width="2"
              height="200"
              fill="#3c2a48"
              opacity=".42"
            />
          ))}
          <path d="M0 10H480M0 192H480" stroke="#c2867d" strokeWidth="9" />
          <use href="#night" x="52" y="32" />
          <use href="#night" x="265" y="32" />
          <path
            d="M0 5Q220 96 480 10"
            stroke="#2a1c28"
            strokeWidth="4"
            fill="none"
          />
          {Array.from({ length: 14 }, (_, i) => (
            <g
              key={i}
              transform={
                "translate(" +
                (12 + 34 * i) +
                " " +
                (12 + Math.sin(i * 0.235) * 42) +
                ")"
              }
            >
              <circle r="16" fill="#ffb35544" />
              <circle r="6" fill="#fff4be" />
            </g>
          ))}
        </g>
      ))}
      {Array.from({ length: 100 }, (_, i) => {
        let x = i % 10,
          y = Math.floor(i / 10),
          rug = x >= 2 && x < 8 && y >= 2 && y < 8;
        return (
          <g
            key={i}
            transform={
              "translate(" +
              (500 + (x - y) * 48) +
              " " +
              (240 + (x + y) * 36.5) +
              ")"
            }
          >
            <path
              d="M-48 0 0 -36.5 48 0 0 36.5Z"
              fill={
                rug
                  ? ["#695486", "#745d90"][(x + y) % 2]
                  : ["#a67177", "#b87b76", "#a86c69"][(i * 13 + y) % 3]
              }
              stroke={rug ? "#67507e" : "#70475b"}
              strokeWidth="2"
            />
            {rug && <path d="M-20 0 0 -15 20 0 0 15Z" fill="#af89af44" />}
          </g>
        );
      })}
      <path
        d="M500 394 730 568 500 743 270 568Z"
        fill="none"
        stroke="#f1bb98"
        strokeWidth="5"
      />
    </svg>
  );
}

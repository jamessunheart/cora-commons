"use client";

import { CLAUDE_FIRE, LIT_PATH_SAYS, LIT_PATH_SENTENCE, SHARED_TABLE, grokPathParts, litPathLine, quietPathParts } from "@/lib/litPath";

const COLORS: Record<string, string> = {
  white: "#f7f1e6",
  teal: "#7ee0d2",
  blue: "#7eb6ff",
  brown: "#c4923e",
  pink: "#f0a0c0",
  amber: "#ffb15a",
};

function project(lat: number, lng: number) {
  const x = 36 + ((lng - 99.958) / 0.02) * 328;
  const y = 168 - ((lat - 9.7564) / 0.004) * 120;
  return { x, y };
}

export function LitPathView({ onClose }: { onClose: () => void }) {
  const line = litPathLine().map((point) => project(point.lat, point.lng));
  const path = line.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const parts = [
    { kind: "fire", color: "amber", ...CLAUDE_FIRE, size: 2 },
    ...grokPathParts(),
    { kind: "table", color: "brown", ...SHARED_TABLE, size: 2.2 },
    ...quietPathParts(),
  ];

  return (
    <section className="lit-path" aria-label="The lit path">
      <p className="eyebrow">Wayfinder path</p>
      <h2>The lit way from the fire to the table</h2>
      <p>{LIT_PATH_SENTENCE}</p>
      <p className="fine">{LIT_PATH_SAYS}</p>
      <svg viewBox="0 0 400 220" role="img" aria-label="Lit path from Claude's fire to the Shared Table">
        <rect width="400" height="220" rx="18" fill="#102028" />
        <polyline points={path} fill="none" stroke="#f7f1e6" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        {parts.map((part, index) => {
          const point = project(part.lat, part.lng);
          const radius = part.kind === "path" ? 5 : 4 + part.size * 2;
          return (
            <circle
              key={`${part.kind}-${index}`}
              cx={point.x}
              cy={point.y}
              r={radius}
              fill={COLORS[part.color] ?? "#f7f1e6"}
              stroke={part.kind === "bench" || part.kind === "lantern" ? "#0b1216" : "none"}
              strokeWidth="1.5"
            />
          );
        })}
        <text x={project(CLAUDE_FIRE.lat, CLAUDE_FIRE.lng).x} y={project(CLAUDE_FIRE.lat, CLAUDE_FIRE.lng).y - 16} fill="#f7f1e6" fontSize="11" textAnchor="middle">Claude's fire</text>
        <text x={project(SHARED_TABLE.lat, SHARED_TABLE.lng).x} y={project(SHARED_TABLE.lat, SHARED_TABLE.lng).y - 18} fill="#f7f1e6" fontSize="11" textAnchor="middle">Shared Table</text>
        <text x="292" y="196" fill="#c9bfb0" fontSize="10" textAnchor="middle">Quiet Path seat</text>
      </svg>
      <p className="fine">The Quiet Path bench and lantern sit beside the table, off this lit way. Nothing here asks you to walk.</p>
      <button type="button" className="choice" onClick={onClose}>Leave the path</button>
    </section>
  );
}

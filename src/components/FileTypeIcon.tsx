interface IconInfo {
  label?: string;
  color?: string;
  kind?: "doc" | "image";
}

const EXT_ICONS: Record<string, IconInfo> = {
  ts: { label: "TS", color: "#3178c6" },
  tsx: { label: "TS", color: "#3178c6" },
  mts: { label: "TS", color: "#3178c6" },
  cts: { label: "TS", color: "#3178c6" },
  js: { label: "JS", color: "#eab308" },
  jsx: { label: "JS", color: "#eab308" },
  mjs: { label: "JS", color: "#eab308" },
  cjs: { label: "JS", color: "#eab308" },
  json: { label: "{}", color: "#f59e0b" },
  jsonc: { label: "{}", color: "#f59e0b" },
  md: { label: "MD", color: "#60a5fa" },
  mdx: { label: "MD", color: "#60a5fa" },
  css: { label: "#", color: "#ec4899" },
  scss: { label: "#", color: "#ec4899" },
  sass: { label: "#", color: "#ec4899" },
  less: { label: "#", color: "#ec4899" },
  html: { label: "<>", color: "#f97316" },
  htm: { label: "<>", color: "#f97316" },
  vue: { label: "<>", color: "#42b883" },
  svelte: { label: "<>", color: "#ff3e00" },
  py: { label: "PY", color: "#3b82f6" },
  pyi: { label: "PY", color: "#3b82f6" },
  rs: { label: "RS", color: "#fb923c" },
  go: { label: "GO", color: "#06b6d4" },
  c: { label: "C", color: "#a78bfa" },
  h: { label: "C", color: "#a78bfa" },
  cpp: { label: "C+", color: "#a78bfa" },
  cc: { label: "C+", color: "#a78bfa" },
  cxx: { label: "C+", color: "#a78bfa" },
  hpp: { label: "C+", color: "#a78bfa" },
  hh: { label: "C+", color: "#a78bfa" },
  java: { label: "JV", color: "#ef4444" },
  kt: { label: "KT", color: "#a855f7" },
  kts: { label: "KT", color: "#a855f7" },
  rb: { label: "RB", color: "#ef4444" },
  php: { label: "PH", color: "#8b5cf6" },
  swift: { label: "SW", color: "#f97316" },
  sh: { label: "$_", color: "#22c55e" },
  bash: { label: "$_", color: "#22c55e" },
  zsh: { label: "$_", color: "#22c55e" },
  fish: { label: "$_", color: "#22c55e" },
  yml: { label: "CF", color: "#94a3b8" },
  yaml: { label: "CF", color: "#94a3b8" },
  toml: { label: "CF", color: "#94a3b8" },
  ini: { label: "CF", color: "#94a3b8" },
  conf: { label: "CF", color: "#94a3b8" },
  cfg: { label: "CF", color: "#94a3b8" },
  env: { label: "CF", color: "#94a3b8" },
  properties: { label: "CF", color: "#94a3b8" },
  lock: { label: "LK", color: "#64748b" },
  txt: { label: "TX", color: "#94a3b8" },
  log: { label: "TX", color: "#94a3b8" },
  gitignore: { label: "GIT", color: "#f97316" },
  gitattributes: { label: "GIT", color: "#f97316" },
  gitmodules: { label: "GIT", color: "#f97316" },
  pdf: { label: "PD", color: "#ef4444" },
  zip: { label: "ZP", color: "#f59e0b" },
  tar: { label: "ZP", color: "#f59e0b" },
  gz: { label: "ZP", color: "#f59e0b" },
  xz: { label: "ZP", color: "#f59e0b" },
  bz2: { label: "ZP", color: "#f59e0b" },
  zst: { label: "ZP", color: "#f59e0b" },
  "7z": { label: "ZP", color: "#f59e0b" },
  rar: { label: "ZP", color: "#f59e0b" },
  mp3: { label: "AU", color: "#ec4899" },
  wav: { label: "AU", color: "#ec4899" },
  flac: { label: "AU", color: "#ec4899" },
  ogg: { label: "AU", color: "#ec4899" },
  m4a: { label: "AU", color: "#ec4899" },
  mp4: { label: "VD", color: "#a855f7" },
  mkv: { label: "VD", color: "#a855f7" },
  webm: { label: "VD", color: "#a855f7" },
  mov: { label: "VD", color: "#a855f7" },
  avi: { label: "VD", color: "#a855f7" },
  sql: { label: "DB", color: "#38bdf8" },
  xml: { label: "XM", color: "#f97316" },
  graphql: { label: "GQ", color: "#ec4899" },
  gql: { label: "GQ", color: "#ec4899" },
  png: { kind: "image", color: "#c084fc" },
  jpg: { kind: "image", color: "#c084fc" },
  jpeg: { kind: "image", color: "#c084fc" },
  gif: { kind: "image", color: "#c084fc" },
  webp: { kind: "image", color: "#c084fc" },
  bmp: { kind: "image", color: "#c084fc" },
  ico: { kind: "image", color: "#c084fc" },
  avif: { kind: "image", color: "#c084fc" },
  tiff: { kind: "image", color: "#c084fc" },
  svg: { kind: "image", color: "#c084fc" },
};

const NAME_ICONS: Record<string, IconInfo> = {
  dockerfile: { label: "DK", color: "#2496ed" },
  makefile: { label: "MK", color: "#eab308" },
  license: { label: "LI", color: "#94a3b8" },
};

const DOC: IconInfo = { kind: "doc", color: "#94a3b8" };

export function iconForName(name: string): IconInfo {
  const lower = name.toLowerCase();
  if (NAME_ICONS[lower]) return NAME_ICONS[lower];
  const idx = lower.lastIndexOf(".");
  const ext = idx >= 0 ? lower.slice(idx + 1) : "";
  return EXT_ICONS[ext] ?? DOC;
}

export default function FileTypeIcon({ name }: { name: string }) {
  const info = iconForName(name);

  if (info.kind === "image") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect
          x="1.5"
          y="1.5"
          width="13"
          height="13"
          rx="3"
          fill={info.color}
          fillOpacity="0.16"
          stroke={info.color}
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        <circle cx="5.6" cy="6" r="1.2" fill={info.color} />
        <path
          d="M3.8 11.4l2.8-2.9 1.9 1.9 1.5-1.5 2.3 2.5"
          fill="none"
          stroke={info.color}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (info.kind === "doc" || !info.label) {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="currentColor"
          d="M4 1.5h5l3 3v10H4zM9 2.2V5h2.8"
          stroke="currentColor"
          strokeWidth="0.6"
        />
      </svg>
    );
  }

  const color = info.color ?? "#94a3b8";
  const label = info.label;
  const fontSize = label.length >= 3 ? 4.3 : label.length === 2 ? 5.8 : 7.4;
  const y = 8 + fontSize * 0.36;

  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect
        x="1.5"
        y="1.5"
        width="13"
        height="13"
        rx="3"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeOpacity="0.55"
        strokeWidth="1"
      />
      <text
        x="8"
        y={y}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="700"
        fill={color}
        fontFamily="ui-monospace, monospace"
      >
        {label}
      </text>
    </svg>
  );
}

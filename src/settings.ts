export interface Settings {
  theme: "dark" | "light";
  accent: string;
  uiFontFamily: string;
  uiFontSize: number;
  terminalFontFamily: string;
  terminalFontSize: number;
}

export const DEFAULT_TERMINAL_FONT = "JetBrains Mono, Fira Code, DejaVu Sans Mono, monospace";
export const DEFAULT_UI_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "#2563eb",
  uiFontFamily: "",
  uiFontSize: 13,
  terminalFontFamily: DEFAULT_TERMINAL_FONT,
  terminalFontSize: 13,
};

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

export function normalizeSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (!raw || typeof raw !== "object") return { ...d };
  const r = raw as Record<string, unknown>;
  return {
    theme: r.theme === "light" ? "light" : "dark",
    accent: typeof r.accent === "string" && HEX_RE.test(r.accent) ? r.accent : d.accent,
    uiFontFamily: typeof r.uiFontFamily === "string" ? r.uiFontFamily.trim() : d.uiFontFamily,
    uiFontSize: clampNum(r.uiFontSize, d.uiFontSize, 10, 22),
    terminalFontFamily:
      typeof r.terminalFontFamily === "string" ? r.terminalFontFamily.trim() : d.terminalFontFamily,
    terminalFontSize: clampNum(r.terminalFontSize, d.terminalFontSize, 8, 28),
  };
}

function hexToRgb(hex: string): [number, number, number] | null {
  if (!HEX_RE.test(hex)) return null;
  let h = hex.slice(1);
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${f(r)}${f(g)}${f(b)}`;
}

function mix(hex: string, target: number, amount: number): string {
  const c = hexToRgb(hex);
  if (!c) return hex;
  return rgbToHex(
    c[0] + (target - c[0]) * amount,
    c[1] + (target - c[1]) * amount,
    c[2] + (target - c[2]) * amount,
  );
}

export function applySettings(s: Settings) {
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  const dark = s.theme === "dark";
  root.style.setProperty("--accent", s.accent);
  root.style.setProperty("--accent-hover", dark ? mix(s.accent, 0, 0.18) : mix(s.accent, 0, 0.15));
  root.style.setProperty("--brand", dark ? mix(s.accent, 255, 0.45) : s.accent);
  root.style.setProperty(
    "--ui-font",
    s.uiFontFamily ? `${s.uiFontFamily}, ${DEFAULT_UI_FONT}` : DEFAULT_UI_FONT,
  );
  root.style.setProperty("--ui-font-size", `${s.uiFontSize}px`);
  root.style.setProperty("--term-font", s.terminalFontFamily || DEFAULT_TERMINAL_FONT);
  root.style.setProperty("--term-font-size", `${s.terminalFontSize}px`);
}

export function terminalTheme(s: Settings) {
  return s.theme === "light"
    ? {
        background: "#ffffff",
        foreground: "#1f2937",
        cursor: "#1d4ed8",
        selectionBackground: "#bfdbfe",
      }
    : {
        background: "#0b0d12",
        foreground: "#e5e7eb",
        cursor: "#93c5fd",
        selectionBackground: "#334155",
      };
}

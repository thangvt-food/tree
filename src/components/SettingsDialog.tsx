import { useState } from "react";
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from "../settings";

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
}

export default function SettingsDialog({ settings, onChange, onClose }: Props) {
  const [uiSizeText, setUiSizeText] = useState(String(settings.uiFontSize));
  const [termSizeText, setTermSizeText] = useState(String(settings.terminalFontSize));

  const update = (patch: Partial<Settings>) => onChange(normalizeSettings({ ...settings, ...patch }));

  const resetAll = () => {
    setUiSizeText(String(DEFAULT_SETTINGS.uiFontSize));
    setTermSizeText(String(DEFAULT_SETTINGS.terminalFontSize));
    onChange({ ...DEFAULT_SETTINGS });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">Cài đặt</div>
        <div className="modal-sub">
          Lưu trong ~/.config/tree/config.json — sửa tay file cũng được, quay lại cửa sổ app là tự áp
          dụng.
        </div>

        <div className="settings-grid">
          <label className="settings-row">
            <span>Theme</span>
            <select
              value={settings.theme}
              onChange={(e) => update({ theme: e.target.value === "light" ? "light" : "dark" })}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </label>

          <label className="settings-row">
            <span>Màu accent</span>
            <span className="settings-color">
              <input
                type="color"
                value={settings.accent}
                onChange={(e) => update({ accent: e.target.value })}
              />
              <code>{settings.accent}</code>
            </span>
          </label>

          <label className="settings-row">
            <span>Font UI</span>
            <input
              type="text"
              value={settings.uiFontFamily}
              placeholder="mặc định hệ thống (Inter, Noto Sans...)"
              onChange={(e) => update({ uiFontFamily: e.target.value })}
            />
          </label>

          <label className="settings-row">
            <span>Cỡ chữ UI</span>
            <input
              type="number"
              min={10}
              max={22}
              step={0.5}
              value={uiSizeText}
              onChange={(e) => {
                setUiSizeText(e.target.value);
                const n = Number(e.target.value);
                if (e.target.value.trim() !== "" && Number.isFinite(n)) update({ uiFontSize: n });
              }}
              onBlur={() => setUiSizeText(String(normalizeSettings(settings).uiFontSize))}
            />
          </label>

          <label className="settings-row">
            <span>Font terminal</span>
            <input
              type="text"
              value={settings.terminalFontFamily}
              placeholder="JetBrains Mono, monospace"
              onChange={(e) => update({ terminalFontFamily: e.target.value })}
            />
          </label>

          <label className="settings-row">
            <span>Cỡ chữ terminal</span>
            <input
              type="number"
              min={8}
              max={28}
              step={0.5}
              value={termSizeText}
              onChange={(e) => {
                setTermSizeText(e.target.value);
                const n = Number(e.target.value);
                if (e.target.value.trim() !== "" && Number.isFinite(n)) update({ terminalFontSize: n });
              }}
              onBlur={() => setTermSizeText(String(normalizeSettings(settings).terminalFontSize))}
            />
          </label>
        </div>

        <div className="modal-actions">
          <button className="left" onClick={resetAll}>
            Mặc định
          </button>
          <button className="primary" onClick={onClose}>
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}

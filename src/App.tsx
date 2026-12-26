import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { open } from "@tauri-apps/plugin-dialog";
import FileTree from "./components/FileTree";
import PreviewPane from "./components/PreviewPane";
import TerminalPane from "./components/TerminalPane";
import SettingsDialog from "./components/SettingsDialog";
import {
  applySettings,
  DEFAULT_SETTINGS,
  normalizeSettings,
  type Settings,
} from "./settings";

export interface TerminalInfo {
  id: number;
  cwd: string;
}

interface Workspace {
  path: string;
  name: string;
}

interface ConfigData {
  workspaces: string[];
  activeWorkspace: string | null;
  terminals: string[];
  activeTerminal: number;
  theme?: string;
  accent?: string;
  uiFontFamily?: string;
  uiFontSize?: number;
  terminalFontFamily?: string;
  terminalFontSize?: number;
}

function baseName(p: string): string {
  const clean = p.replace(/\/+$/, "");
  const parts = clean.split("/");
  return parts[parts.length - 1] || p;
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeRoot, setActiveRoot] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [terminals, setTerminals] = useState<TerminalInfo[]>([]);
  const [activeId, setActiveId] = useState<number>(0);
  const [treeVersion, setTreeVersion] = useState(0);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const nextId = useRef(1);
  const toastTimer = useRef<number | null>(null);
  const loadedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  useEffect(() => {
    Promise.all([invoke<string>("home_dir"), invoke<ConfigData>("load_config")])
      .then(([home, cfg]) => {
        const saved = (cfg.workspaces ?? []).filter((p) => typeof p === "string" && p.length > 0);
        const paths = saved.length > 0 ? saved : [home];
        const list: Workspace[] = paths.map((p) => ({ path: p, name: baseName(p) }));
        const active = list.find((w) => w.path === cfg.activeWorkspace) ?? list[0];

        const savedTerminals = (cfg.terminals ?? []).filter((c) => typeof c === "string");
        const cwds = savedTerminals.length > 0 ? savedTerminals : [active.path];
        const termList: TerminalInfo[] = cwds.map((cwd, i) => ({ id: i + 1, cwd }));
        const idx = Math.max(0, Math.min(cfg.activeTerminal ?? 0, termList.length - 1));

        setWorkspaces(list);
        setActiveRoot(active.path);
        setTerminals(termList);
        setActiveId(termList[idx].id);
        setSettings(normalizeSettings(cfg));
        nextId.current = termList.length + 1;
        loadedRef.current = true;
      })
      .catch((err) => {
        showToast(`Lỗi tải config: ${err}`);
        invoke<string>("home_dir")
          .then((home) => {
            const list: Workspace[] = [{ path: home, name: baseName(home) }];
            setWorkspaces(list);
            setActiveRoot(home);
            setTerminals([{ id: 1, cwd: home }]);
            setActiveId(1);
            nextId.current = 2;
            loadedRef.current = true;
          })
          .catch(() => {});
      });
  }, [showToast]);

  useEffect(() => {
    applySettings(settings);
  }, [settings]);

  useEffect(() => {
    const reloadSettings = () => {
      invoke<ConfigData>("load_config")
        .then((cfg) => {
          const next = normalizeSettings(cfg);
          setSettings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        })
        .catch(() => {});
    };
    window.addEventListener("focus", reloadSettings);
    return () => window.removeEventListener("focus", reloadSettings);
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    const timer = window.setTimeout(() => {
      const activeIdx = terminals.findIndex((t) => t.id === activeId);
      const data: ConfigData = {
        workspaces: workspaces.map((w) => w.path),
        activeWorkspace: activeRoot || null,
        terminals: terminals.map((t) => t.cwd),
        activeTerminal: activeIdx < 0 ? 0 : activeIdx,
        ...settings,
      };
      invoke("save_config", { config: data }).catch((err) => showToast(`Lỗi lưu config: ${err}`));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [workspaces, activeRoot, terminals, activeId, settings, showToast]);

  const newTerminal = useCallback(
    (cwd?: string) => {
      const id = nextId.current++;
      setTerminals((prev) => [...prev, { id, cwd: cwd ?? activeRoot }]);
      setActiveId(id);
    },
    [activeRoot],
  );

  const closeTerminal = (id: number) => {
    const idx = terminals.findIndex((t) => t.id === id);
    const rest = terminals.filter((t) => t.id !== id);
    setTerminals(rest);
    if (activeId === id) {
      const next = rest[Math.min(idx, rest.length - 1)] ?? rest[rest.length - 1];
      if (next) setActiveId(next.id);
    }
  };

  const addWorkspace = async () => {
    try {
      const dir = await open({ directory: true, multiple: false, title: "Chọn thư mục workspace" });
      if (typeof dir !== "string" || !dir) return;
      const clean = dir.replace(/\/+$/, "") || "/";
      setWorkspaces((prev) =>
        prev.some((w) => w.path === clean) ? prev : [...prev, { path: clean, name: baseName(clean) }],
      );
      setActiveRoot(clean);
    } catch (err) {
      showToast(`Lỗi: ${err}`);
    }
  };

  const removeWorkspace = (path: string) => {
    const rest = workspaces.filter((w) => w.path !== path);
    setWorkspaces(rest);
    if (activeRoot === path) {
      const next = rest[rest.length - 1];
      setActiveRoot(next ? next.path : "");
    }
  };

  const copyRoot = async () => {
    if (!activeRoot) return;
    try {
      await writeText(activeRoot);
      showToast(`Đã copy: ${activeRoot}`);
    } catch (err) {
      showToast(`Lỗi: ${err}`);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Tree</div>

        <div className="ws-tabs">
          {workspaces.map((w) => (
            <div
              key={w.path}
              className={"ws-tab" + (w.path === activeRoot ? " active" : "")}
              title={w.path}
              onClick={() => setActiveRoot(w.path)}
            >
              <span className="ws-name">{w.name}</span>
              <button
                className="ws-close"
                title="Đóng workspace"
                onClick={(e) => {
                  e.stopPropagation();
                  removeWorkspace(w.path);
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button className="ws-add" title="Thêm workspace" onClick={addWorkspace}>
            +
          </button>
        </div>

        <button onClick={() => setSettingsOpen(true)}>Cài đặt</button>
        <button onClick={copyRoot} disabled={!activeRoot}>
          Copy path
        </button>
        <button onClick={() => setTreeVersion((v) => v + 1)} disabled={!activeRoot}>
          Làm mới
        </button>
        <button className="primary" onClick={() => newTerminal(activeRoot)}>
          + Terminal
        </button>
      </header>

      <div className="body">
        <aside className="sidebar">
          {activeRoot ? (
            <FileTree
              key={activeRoot}
              root={activeRoot}
              version={treeVersion}
              onOpenFile={setSelected}
              onOpenTerminal={(dir) => newTerminal(dir)}
              onRefresh={() => setTreeVersion((v) => v + 1)}
              onToast={showToast}
            />
          ) : (
            <div className="sidebar-empty">
              <div>Chưa có workspace</div>
              <button className="primary" onClick={addWorkspace}>
                Mở thư mục
              </button>
            </div>
          )}
        </aside>

        <main className="main">
          <PreviewPane path={selected} onToast={showToast} />

          <section className="terminal-area">
            <div className="term-tabs">
              {terminals.map((t) => (
                <div
                  key={t.id}
                  className={"term-tab" + (t.id === activeId ? " active" : "")}
                  onClick={() => setActiveId(t.id)}
                >
                  <span>Terminal {t.id}</span>
                  <button
                    className="term-tab-close"
                    title="Đóng terminal"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTerminal(t.id);
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {terminals.length === 0 && <span className="term-empty">Chưa có terminal</span>}
            </div>
            <div className="term-panes">
              {terminals.map((t) => (
                <TerminalPane
                  key={t.id}
                  id={t.id}
                  cwd={t.cwd}
                  active={t.id === activeId}
                  settings={settings}
                />
              ))}
              {terminals.length === 0 && (
                <div className="term-placeholder">
                  <button className="primary" onClick={() => newTerminal(activeRoot)}>
                    Mở terminal
                  </button>
                </div>
              )}
            </div>
          </section>
        </main>
      </div>

      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

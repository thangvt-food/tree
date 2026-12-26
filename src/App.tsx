import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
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
  sidebarWidth?: number;
}

type ActiveTab = { kind: "file"; path: string } | { kind: "terminal"; id: number } | null;

const SIDEBAR_MIN = 160;
const SIDEBAR_MAX = 800;

function clampSidebar(w: unknown): number {
  const n = typeof w === "number" && Number.isFinite(w) ? w : 300;
  return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(n)));
}

function baseName(p: string): string {
  const clean = p.replace(/\/+$/, "");
  const parts = clean.split("/");
  return parts[parts.length - 1] || p;
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeRoot, setActiveRoot] = useState("");
  const [fileTabs, setFileTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>(null);
  const [terminals, setTerminals] = useState<TerminalInfo[]>([]);
  const [treeVersion, setTreeVersion] = useState(0);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const nextId = useRef(1);
  const toastTimer = useRef<number | null>(null);
  const loadedRef = useRef(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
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
        setActiveTab({ kind: "terminal", id: termList[idx].id });
        setSidebarWidth(clampSidebar(cfg.sidebarWidth));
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
            setActiveTab({ kind: "terminal", id: 1 });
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
      let activeTerminal = 0;
      if (activeTab?.kind === "terminal") {
        const i = terminals.findIndex((t) => t.id === activeTab.id);
        if (i >= 0) activeTerminal = i;
      }
      const data: ConfigData = {
        workspaces: workspaces.map((w) => w.path),
        activeWorkspace: activeRoot || null,
        terminals: terminals.map((t) => t.cwd),
        activeTerminal,
        sidebarWidth,
        ...settings,
      };
      invoke("save_config", { config: data }).catch((err) => showToast(`Lỗi lưu config: ${err}`));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [workspaces, activeRoot, terminals, activeTab, sidebarWidth, settings, showToast]);

  const openFile = useCallback((path: string) => {
    setFileTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActiveTab({ kind: "file", path });
  }, []);

  const closeFile = (path: string) => {
    const idx = fileTabs.indexOf(path);
    const rest = fileTabs.filter((p) => p !== path);
    setFileTabs(rest);
    if (activeTab?.kind === "file" && activeTab.path === path) {
      const nextFile = rest[Math.min(idx, rest.length - 1)] ?? rest[rest.length - 1];
      if (nextFile) setActiveTab({ kind: "file", path: nextFile });
      else if (terminals.length > 0) {
        setActiveTab({ kind: "terminal", id: terminals[terminals.length - 1].id });
      } else {
        setActiveTab(null);
      }
    }
  };

  const newTerminal = useCallback(
    (cwd?: string) => {
      const id = nextId.current++;
      setTerminals((prev) => [...prev, { id, cwd: cwd ?? activeRoot }]);
      setActiveTab({ kind: "terminal", id });
    },
    [activeRoot],
  );

  const closeTerminal = (id: number) => {
    const idx = terminals.findIndex((t) => t.id === id);
    const rest = terminals.filter((t) => t.id !== id);
    setTerminals(rest);
    if (activeTab?.kind === "terminal" && activeTab.id === id) {
      const next = rest[Math.min(idx, rest.length - 1)] ?? rest[rest.length - 1];
      if (next) setActiveTab({ kind: "terminal", id: next.id });
      else if (fileTabs.length > 0) setActiveTab({ kind: "file", path: fileTabs[fileTabs.length - 1] });
      else setActiveTab(null);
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

  const startResize = (e: ReactMouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    let lastW = startW;
    const sidebarEl = sidebarRef.current;
    const onMove = (ev: MouseEvent) => {
      lastW = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(startW + ev.clientX - startX)));
      if (sidebarEl) sidebarEl.style.width = `${lastW}px`;
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      setSidebarWidth(lastW);
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const hasTabs = fileTabs.length > 0 || terminals.length > 0;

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
        <aside className="sidebar" ref={sidebarRef} style={{ width: sidebarWidth }}>
          {activeRoot ? (
            <FileTree
              key={activeRoot}
              root={activeRoot}
              version={treeVersion}
              onOpenFile={openFile}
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
        <div
          className="sidebar-resizer"
          title="Kéo để chỉnh kích thước sidebar"
          onMouseDown={startResize}
        />

        <main className="main">
          <div className="main-tabs">
            {fileTabs.map((path) => (
              <div
                key={"f:" + path}
                className={
                  "main-tab" + (activeTab?.kind === "file" && activeTab.path === path ? " active" : "")
                }
                title={path}
                onClick={() => setActiveTab({ kind: "file", path })}
              >
                <span className="main-tab-icon file" />
                <span className="main-tab-name">{baseName(path)}</span>
                <button
                  className="main-tab-close"
                  title="Đóng file"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeFile(path);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            {terminals.map((t) => (
              <div
                key={"t:" + t.id}
                className={
                  "main-tab" + (activeTab?.kind === "terminal" && activeTab.id === t.id ? " active" : "")
                }
                onClick={() => setActiveTab({ kind: "terminal", id: t.id })}
              >
                <span className="main-tab-icon term" />
                <span className="main-tab-name">Terminal {t.id}</span>
                <button
                  className="main-tab-close"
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
            {!hasTabs && <span className="main-tab-empty">Chưa có tab nào</span>}
          </div>

          <div className="main-content">
            {activeTab?.kind === "file" && (
              <div className="main-pane preview-pane">
                <PreviewPane path={activeTab.path} onToast={showToast} />
              </div>
            )}
            {terminals.map((t) => (
              <TerminalPane
                key={t.id}
                id={t.id}
                cwd={t.cwd}
                active={activeTab?.kind === "terminal" && activeTab.id === t.id}
                settings={settings}
              />
            ))}
            {!activeTab && (
              <div className="main-placeholder">
                <div>Mở file từ cây thư mục hoặc mở terminal mới</div>
                <button className="primary" onClick={() => newTerminal(activeRoot)}>
                  + Terminal
                </button>
              </div>
            )}
          </div>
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

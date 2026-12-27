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
  workspace: string;
  name: string;
  custom: boolean;
}

interface Workspace {
  path: string;
  name: string;
}

interface FileTab {
  key: string;
  kind: "file";
  path: string;
}

interface TermTab {
  key: string;
  kind: "terminal";
  term: TerminalInfo;
}

type MainTab = FileTab | TermTab;

interface ConfigData {
  workspaces: string[];
  activeWorkspace: string | null;
  terminals: string[];
  terminalNames?: string[];
  terminalCustom?: boolean[];
  terminalWorkspaces?: string[];
  activeTerminal: number;
  theme?: string;
  accent?: string;
  uiFontFamily?: string;
  uiFontSize?: number;
  terminalFontFamily?: string;
  terminalFontSize?: number;
  sidebarWidth?: number;
}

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

function fileTab(path: string): FileTab {
  return { key: `file:${path}`, kind: "file", path };
}

function termTab(term: TerminalInfo): TermTab {
  return { key: `term:${term.id}`, kind: "terminal", term };
}

function autoTermName(cwd: string, id: number): string {
  const b = baseName(cwd);
  return b && b !== "/" ? b : `Terminal ${id}`;
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeRoot, setActiveRoot] = useState("");
  const [tabs, setTabs] = useState<MainTab[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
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
        const workspacePaths = paths;
        const termList: TerminalInfo[] = cwds.map((savedCwd, i) => {
          const id = i + 1;
          const savedName = cfg.terminalNames?.[i];
          const custom = !!cfg.terminalCustom?.[i];
          const savedWs = cfg.terminalWorkspaces?.[i] ?? "";
          const wsValid = savedWs.length > 0 && workspacePaths.includes(savedWs);
          const workspace = wsValid ? savedWs : active.path;
          const cwd = wsValid ? savedCwd : active.path;
          let name: string;
          if (custom && typeof savedName === "string" && savedName.trim()) {
            name = savedName.trim();
          } else if (!wsValid) {
            name = autoTermName(cwd, id);
          } else {
            name =
              typeof savedName === "string" && savedName.trim()
                ? savedName.trim()
                : autoTermName(cwd, id);
          }
          return { id, cwd, workspace, name, custom };
        });
        const idx = Math.max(0, Math.min(cfg.activeTerminal ?? 0, termList.length - 1));

        setWorkspaces(list);
        setActiveRoot(active.path);
        setTabs(termList.map(termTab));
        setActiveKey(`term:${termList[idx].id}`);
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
            const term: TerminalInfo = {
              id: 1,
              cwd: home,
              workspace: home,
              name: autoTermName(home, 1),
              custom: false,
            };
            setWorkspaces(list);
            setActiveRoot(home);
            setTabs([termTab(term)]);
            setActiveKey("term:1");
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
      const termTabs = tabs.filter((t): t is TermTab => t.kind === "terminal");
      let activeTerminal = 0;
      if (activeKey?.startsWith("term:")) {
        const i = termTabs.findIndex((t) => t.key === activeKey);
        if (i >= 0) activeTerminal = i;
      }
      const data: ConfigData = {
        workspaces: workspaces.map((w) => w.path),
        activeWorkspace: activeRoot || null,
        terminals: termTabs.map((t) => t.term.cwd),
        terminalNames: termTabs.map((t) => t.term.name),
        terminalCustom: termTabs.map((t) => t.term.custom),
        terminalWorkspaces: termTabs.map((t) => t.term.workspace),
        activeTerminal,
        sidebarWidth,
        ...settings,
      };
      invoke("save_config", { config: data }).catch((err) => showToast(`Lỗi lưu config: ${err}`));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [workspaces, activeRoot, tabs, activeKey, sidebarWidth, settings, showToast]);

  const openFile = useCallback((path: string) => {
    const key = `file:${path}`;
    setTabs((prev) => (prev.some((t) => t.key === key) ? prev : [...prev, fileTab(path)]));
    setActiveKey(key);
  }, []);

  const newTerminal = useCallback(
    (cwd?: string, workspace?: string) => {
      const id = nextId.current++;
      const dir = cwd ?? activeRoot;
      const ws = workspace ?? activeRoot;
      const term: TerminalInfo = {
        id,
        cwd: dir,
        workspace: ws,
        name: autoTermName(dir, id),
        custom: false,
      };
      setTabs((prev) => [...prev, termTab(term)]);
      setActiveKey(`term:${id}`);
    },
    [activeRoot],
  );

  const closeTab = (key: string) => {
    const idx = tabs.findIndex((t) => t.key === key);
    const rest = tabs.filter((t) => t.key !== key);
    setTabs(rest);
    if (renamingKey === key) setRenamingKey(null);
    if (activeKey === key) {
      const next = rest[Math.min(idx, rest.length - 1)] ?? rest[rest.length - 1];
      setActiveKey(next ? next.key : null);
    }
  };

  const updateTerminalTitle = useCallback((id: number, rawTitle: string) => {
    const clean = rawTitle.replace(/\s+/g, " ").trim().slice(0, 48);
    if (!clean) return;
    setTabs((prev) => {
      let changed = false;
      const next = prev.map((t) => {
        if (t.kind !== "terminal" || t.term.id !== id || t.term.custom) return t;
        const fallback = autoTermName(t.term.cwd, t.term.id);
        const name = clean || fallback;
        if (t.term.name === name) return t;
        changed = true;
        return { ...t, term: { ...t.term, name } };
      });
      return changed ? next : prev;
    });
  }, []);

  const startRename = (tab: TermTab) => {
    setRenamingKey(tab.key);
    setRenameText(tab.term.name);
  };

  const commitRename = () => {
    if (!renamingKey) return;
    const key = renamingKey;
    const value = renameText.trim();
    setRenamingKey(null);
    setTabs((prev) =>
      prev.map((t) => {
        if (t.key !== key || t.kind !== "terminal") return t;
        if (!value) {
          return {
            ...t,
            term: { ...t.term, custom: false, name: autoTermName(t.term.cwd, t.term.id) },
          };
        }
        return { ...t, term: { ...t.term, custom: true, name: value.slice(0, 60) } };
      }),
    );
  };

  const startTabDrag = (e: ReactMouseEvent, key: string) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest(".main-tab-close") || target.closest(".main-tab-input")) return;
    let dragging = false;
    const startX = e.clientX;
    const onMove = (ev: MouseEvent) => {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) < 5) return;
        dragging = true;
        setDraggingKey(key);
      }
      const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const tabEl = under?.closest(".main-tab") as HTMLElement | null;
      const targetKey = tabEl?.dataset.tabKey;
      if (!targetKey || targetKey === key) return;
      const rect = tabEl!.getBoundingClientRect();
      const after = ev.clientX > rect.left + rect.width / 2;
      setTabs((prev) => {
        const from = prev.findIndex((t) => t.key === key);
        if (from < 0) return prev;
        const next = [...prev];
        const [item] = next.splice(from, 1);
        let insertAt = next.findIndex((t) => t.key === targetKey);
        if (insertAt < 0) return prev;
        if (after) insertAt += 1;
        next.splice(insertAt, 0, item);
        return next;
      });
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (dragging) {
        setDraggingKey(null);
        setActiveKey(key);
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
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

  const activeTab = tabs.find((t) => t.key === activeKey) ?? null;
  const termTabs = tabs.filter((t): t is TermTab => t.kind === "terminal");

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
              onOpenTerminal={(dir) => newTerminal(dir, activeRoot)}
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
            {tabs.map((tab) => {
              const isActive = tab.key === activeKey;
              const label = tab.kind === "file" ? baseName(tab.path) : tab.term.name;
              const title =
                tab.kind === "file"
                  ? tab.path
                  : `${tab.term.cwd} — kéo để đổi thứ tự, double-click để đổi tên`;
              return (
                <div
                  key={tab.key}
                  data-tab-key={tab.key}
                  className={
                    "main-tab" +
                    (isActive ? " active" : "") +
                    (draggingKey === tab.key ? " dragging" : "")
                  }
                  title={title}
                  onClick={() => setActiveKey(tab.key)}
                  onMouseDown={(e) => startTabDrag(e, tab.key)}
                  onDoubleClick={() => {
                    if (tab.kind === "terminal") startRename(tab);
                  }}
                >
                  <span className={"main-tab-icon " + (tab.kind === "file" ? "file" : "term")} />
                  {renamingKey === tab.key && tab.kind === "terminal" ? (
                    <input
                      className="main-tab-input"
                      value={renameText}
                      autoFocus
                      onChange={(e) => setRenameText(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          setRenamingKey(null);
                        }
                      }}
                    />
                  ) : (
                    <span className="main-tab-name">{label}</span>
                  )}
                  <button
                    className="main-tab-close"
                    title="Đóng tab"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.key);
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
            {tabs.length === 0 && <span className="main-tab-empty">Chưa có tab nào</span>}
          </div>

          <div className="main-content">
            {activeTab?.kind === "file" && (
              <div className="main-pane preview-pane">
                <PreviewPane path={activeTab.path} onToast={showToast} />
              </div>
            )}
            {termTabs.map((t) => (
              <TerminalPane
                key={t.term.id}
                id={t.term.id}
                cwd={t.term.cwd}
                active={activeTab?.kind === "terminal" && activeTab.term.id === t.term.id}
                settings={settings}
                onTitleChange={updateTerminalTitle}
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

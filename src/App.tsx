import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { open } from "@tauri-apps/plugin-dialog";
import FileTree from "./components/FileTree";
import PreviewPane from "./components/PreviewPane";
import TerminalPane from "./components/TerminalPane";

export interface TerminalInfo {
  id: number;
  cwd: string;
}

interface Workspace {
  path: string;
  name: string;
}

const WS_KEY = "tree.workspaces";
const WS_ACTIVE_KEY = "tree.activeWorkspace";

function baseName(p: string): string {
  const clean = p.replace(/\/+$/, "");
  const parts = clean.split("/");
  return parts[parts.length - 1] || p;
}

function loadWorkspacePaths(): string[] {
  try {
    const raw = localStorage.getItem(WS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeRoot, setActiveRoot] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [terminals, setTerminals] = useState<TerminalInfo[]>([]);
  const [activeId, setActiveId] = useState<number>(0);
  const [treeVersion, setTreeVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const nextId = useRef(1);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  useEffect(() => {
    invoke<string>("home_dir")
      .then((home) => {
        const saved = loadWorkspacePaths();
        const paths = saved.length > 0 ? saved : [home];
        const list: Workspace[] = paths.map((p) => ({ path: p, name: baseName(p) }));
        const savedActive = localStorage.getItem(WS_ACTIVE_KEY);
        const active = list.find((w) => w.path === savedActive) ?? list[0];
        setWorkspaces(list);
        setActiveRoot(active.path);
        const id = nextId.current++;
        setTerminals([{ id, cwd: active.path }]);
        setActiveId(id);
      })
      .catch((err) => showToast(`Lỗi: ${err}`));
  }, [showToast]);

  useEffect(() => {
    if (workspaces.length === 0 && !activeRoot) return;
    localStorage.setItem(WS_KEY, JSON.stringify(workspaces.map((w) => w.path)));
  }, [workspaces, activeRoot]);

  useEffect(() => {
    if (activeRoot) localStorage.setItem(WS_ACTIVE_KEY, activeRoot);
  }, [activeRoot]);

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
        <div className="root-path" title={activeRoot}>
          {activeRoot || "Chưa mở workspace nào"}
        </div>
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
          <div className="ws-bar">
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
            </div>
            <button className="ws-add" title="Thêm workspace" onClick={addWorkspace}>
              +
            </button>
          </div>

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
                <TerminalPane key={t.id} id={t.id} cwd={t.cwd} active={t.id === activeId} />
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

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

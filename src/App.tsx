import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import FileTree from "./components/FileTree";
import PreviewPane from "./components/PreviewPane";
import TerminalPane from "./components/TerminalPane";

export interface TerminalInfo {
  id: number;
  cwd: string;
}

export default function App() {
  const [root, setRoot] = useState("");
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
        setRoot(home);
        const id = nextId.current++;
        setTerminals([{ id, cwd: home }]);
        setActiveId(id);
      })
      .catch((err) => showToast(`Lỗi: ${err}`));
  }, [showToast]);

  const newTerminal = useCallback(
    (cwd?: string) => {
      const id = nextId.current++;
      setTerminals((prev) => [...prev, { id, cwd: cwd ?? root }]);
      setActiveId(id);
    },
    [root],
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

  const copyRoot = async () => {
    if (!root) return;
    try {
      await writeText(root);
      showToast(`Đã copy: ${root}`);
    } catch (err) {
      showToast(`Lỗi: ${err}`);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Tree</div>
        <div className="root-path" title={root}>
          {root || "Đang tải..."}
        </div>
        <button onClick={copyRoot}>Copy path</button>
        <button onClick={() => setTreeVersion((v) => v + 1)}>Làm mới</button>
        <button className="primary" onClick={() => newTerminal(root)}>
          + Terminal
        </button>
      </header>

      <div className="body">
        <aside className="sidebar">
          {root && (
            <FileTree
              root={root}
              version={treeVersion}
              onOpenFile={setSelected}
              onOpenTerminal={(dir) => newTerminal(dir)}
              onRefresh={() => setTreeVersion((v) => v + 1)}
              onToast={showToast}
            />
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
                  <button className="primary" onClick={() => newTerminal(root)}>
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

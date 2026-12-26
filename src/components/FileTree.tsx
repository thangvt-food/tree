import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";

export interface EntryInfo {
  name: string;
  path: string;
  is_dir: boolean;
  is_symlink: boolean;
}

interface Props {
  root: string;
  version: number;
  onOpenFile: (path: string) => void;
  onOpenTerminal: (dir: string) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

interface MenuState {
  x: number;
  y: number;
  entry: EntryInfo;
}

interface PromptState {
  mode: "rename" | "create";
  target: EntryInfo;
}

interface ListProps {
  version: number;
  onOpenFile: (path: string) => void;
  onOpenTerminal: (dir: string) => void;
  onContextMenu: (e: ReactMouseEvent, entry: EntryInfo) => void;
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {open ? (
        <path
          fill="currentColor"
          d="M1.5 3.5h4l1.4 1.5h7.6v1H6.2L4 13H1.5zM5.5 7h9L12.6 13H3.9z"
        />
      ) : (
        <path fill="currentColor" d="M1.5 3.5h4l1.4 1.5h7.6v8h-13z" />
      )}
    </svg>
  );
}

function FileIcon() {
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

function Node({
  entry,
  depth,
  version,
  onOpenFile,
  onOpenTerminal,
  onContextMenu,
}: {
  entry: EntryInfo;
  depth: number;
} & ListProps) {
  const [open, setOpen] = useState(false);
  const isDir = entry.is_dir;

  return (
    <div className="node">
      <div
        className={"node-row" + (isDir ? " dir" : " file")}
        style={{ paddingLeft: 10 + depth * 14 }}
        onClick={() => (isDir ? setOpen((o) => !o) : onOpenFile(entry.path))}
        onContextMenu={(e) => onContextMenu(e, entry)}
        title={entry.path}
      >
        <span className="node-caret">{isDir ? (open ? "▾" : "▸") : ""}</span>
        <span className={"node-icon " + (isDir ? "dir" : "file")}>
          {isDir ? <FolderIcon open={open} /> : <FileIcon />}
        </span>
        <span className="node-name">{entry.name}</span>
      </div>
      {isDir && open && (
        <DirList
          path={entry.path}
          depth={depth + 1}
          version={version}
          onOpenFile={onOpenFile}
          onOpenTerminal={onOpenTerminal}
          onContextMenu={onContextMenu}
        />
      )}
    </div>
  );
}

function DirList({
  path,
  depth,
  version,
  onOpenFile,
  onOpenTerminal,
  onContextMenu,
}: {
  path: string;
  depth: number;
} & ListProps) {
  const [items, setItems] = useState<EntryInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    invoke<EntryInfo[]>("list_dir", { path })
      .then((list) => {
        if (!cancelled) {
          setItems(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  if (error) {
    return (
      <div className="tree-error" style={{ paddingLeft: 10 + depth * 14 }}>
        {error}
      </div>
    );
  }
  if (items === null) {
    return (
      <div className="tree-loading" style={{ paddingLeft: 10 + depth * 14 }}>
        ...
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="tree-empty" style={{ paddingLeft: 10 + depth * 14 }}>
        (trống)
      </div>
    );
  }
  return (
    <>
      {items.map((entry) => (
        <Node
          key={entry.path}
          entry={entry}
          depth={depth}
          version={version}
          onOpenFile={onOpenFile}
          onOpenTerminal={onOpenTerminal}
          onContextMenu={onContextMenu}
        />
      ))}
    </>
  );
}

export default function FileTree({
  root,
  version,
  onOpenFile,
  onOpenTerminal,
  onRefresh,
  onToast,
}: Props) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const rootEntry: EntryInfo = {
    name: root.replace(/\/+$/, "").split("/").pop() || root,
    path: root,
    is_dir: true,
    is_symlink: false,
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("contextmenu", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("contextmenu", close);
    };
  }, [menu]);

  useEffect(() => {
    if (prompt) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [prompt]);

  const copyPath = async (p: string) => {
    try {
      await writeText(p);
      onToast(`Đã copy: ${p}`);
    } catch (err) {
      onToast(`Lỗi: ${err}`);
    }
  };

  const startRename = (entry: EntryInfo) => {
    setName(entry.name);
    setPrompt({ mode: "rename", target: entry });
    setMenu(null);
  };

  const startCreate = (dir: EntryInfo) => {
    setName("");
    setPrompt({ mode: "create", target: dir });
    setMenu(null);
  };

  const submitPrompt = async () => {
    if (!prompt) return;
    const { mode, target } = prompt;
    const value = name.trim();
    setPrompt(null);
    if (!value) return;
    try {
      if (mode === "rename") {
        if (value === target.name) return;
        const result = await invoke<string>("rename_entry", { path: target.path, newName: value });
        onToast(`Đã đổi tên: ${result}`);
        onRefresh();
      } else {
        const created = await invoke<string>("create_file", { dir: target.path, name: value });
        onToast(`Đã tạo: ${created}`);
        onRefresh();
        onOpenFile(created);
      }
    } catch (err) {
      onToast(`Lỗi: ${err}`);
    }
  };

  const openMenu = (e: ReactMouseEvent, entry: EntryInfo) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, entry });
  };

  return (
    <div className="tree">
      <div
        className="tree-root"
        title={root}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenu({ x: e.clientX, y: e.clientY, entry: rootEntry });
        }}
      >
        <span className="tree-root-path">{root}</span>
        <button
          className="tree-root-btn"
          title="Tạo file mới trong thư mục gốc"
          onClick={(e) => {
            e.stopPropagation();
            startCreate(rootEntry);
          }}
        >
          + File
        </button>
      </div>

      <DirList
        path={root}
        depth={0}
        version={version}
        onOpenFile={onOpenFile}
        onOpenTerminal={onOpenTerminal}
        onContextMenu={openMenu}
      />

      {menu && (
        <div
          className="ctx-menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              copyPath(menu.entry.path);
              setMenu(null);
            }}
          >
            Copy path
          </button>
          {menu.entry.path !== root && (
            <button onClick={() => startRename(menu.entry)}>Đổi tên</button>
          )}
          {menu.entry.is_dir && (
            <button onClick={() => startCreate(menu.entry)}>Tạo file mới</button>
          )}
          {menu.entry.is_dir ? (
            <button
              onClick={() => {
                onOpenTerminal(menu.entry.path);
                setMenu(null);
              }}
            >
              Mở terminal tại đây
            </button>
          ) : (
            <button
              onClick={() => {
                onOpenFile(menu.entry.path);
                setMenu(null);
              }}
            >
              Preview
            </button>
          )}
        </div>
      )}

      {prompt && (
        <div className="modal-backdrop" onClick={() => setPrompt(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              {prompt.mode === "rename" ? "Đổi tên" : "Tạo file mới"}
            </div>
            <div className="modal-sub" title={prompt.target.path}>
              {prompt.target.path}
            </div>
            <input
              ref={inputRef}
              value={name}
              placeholder={prompt.mode === "create" ? "tên file, ví dụ notes.md" : ""}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitPrompt();
                if (e.key === "Escape") setPrompt(null);
              }}
            />
            <div className="modal-actions">
              <button onClick={() => setPrompt(null)}>Huỷ</button>
              <button className="primary" onClick={submitPrompt}>
                {prompt.mode === "rename" ? "Đổi tên" : "Tạo file"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

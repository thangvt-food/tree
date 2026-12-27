import { memo, useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import {
  DEFAULT_TERMINAL_FONT,
  terminalTheme,
  type Settings,
} from "../settings";

interface Props {
  id: number;
  cwd: string;
  active: boolean;
  settings: Settings;
  onTitleChange: (id: number, title: string) => void;
}

interface OutputPayload {
  id: number;
  data: string;
}

interface ExitPayload {
  id: number;
}

function TerminalPane({ id, cwd, active, settings, onTitleChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const onTitleRef = useRef(onTitleChange);
  onTitleRef.current = onTitleChange;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let disposed = false;
    const unlistens: UnlistenFn[] = [];

    const term = new Terminal({
      fontSize: settings.terminalFontSize,
      fontFamily: settings.terminalFontFamily || DEFAULT_TERMINAL_FONT,
      cursorBlink: true,
      scrollback: 10000,
      theme: terminalTheme(settings),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    termRef.current = term;
    fitRef.current = fit;
    try {
      fit.fit();
    } catch {
      /* pane đang ẩn */
    }

    term.onData((data) => {
      invoke("write_terminal", { id, data }).catch(() => {});
    });
    term.onResize(({ cols, rows }) => {
      invoke("resize_terminal", { id, cols, rows }).catch(() => {});
    });
    term.onTitleChange((title) => {
      onTitleRef.current(id, title);
    });

    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      const k = e.key.toLowerCase();
      if (e.ctrlKey && e.shiftKey && k === "c") {
        const sel = term.getSelection();
        if (sel) {
          writeText(sel).catch(() => {});
          term.clearSelection();
        }
        e.preventDefault();
        return false;
      }
      if (e.ctrlKey && e.shiftKey && k === "v") {
        readText()
          .then((t) => {
            if (t) invoke("write_terminal", { id, data: t }).catch(() => {});
          })
          .catch(() => {});
        e.preventDefault();
        return false;
      }
      return true;
    });

    invoke("start_terminal", { id, cwd, cols: term.cols, rows: term.rows, shell: null }).catch(
      (err) => {
        term.writeln(`\r\n[Lỗi khởi động terminal] ${err}`);
      },
    );

    const p1 = listen<OutputPayload>("terminal-output", (ev) => {
      if (ev.payload.id === id) term.write(ev.payload.data);
    });
    const p2 = listen<ExitPayload>("terminal-exit", (ev) => {
      if (ev.payload.id === id) term.write("\r\n[Tiến trình đã thoát]\r\n");
    });
    Promise.all([p1, p2]).then((fns) => {
      if (disposed) fns.forEach((f) => f());
      else unlistens.push(...fns);
    });

    let fitTimer: number | undefined;
    const ro = new ResizeObserver(() => {
      if (!activeRef.current) return;
      if (fitTimer !== undefined) window.clearTimeout(fitTimer);
      fitTimer = window.setTimeout(() => {
        fitTimer = undefined;
        try {
          fit.fit();
        } catch {
          /* ignore */
        }
      }, 60);
    });
    ro.observe(el);

    return () => {
      disposed = true;
      if (fitTimer !== undefined) window.clearTimeout(fitTimer);
      ro.disconnect();
      unlistens.forEach((f) => f());
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      invoke("kill_terminal", { id }).catch(() => {});
    };
  }, [id, cwd]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontFamily = settings.terminalFontFamily || DEFAULT_TERMINAL_FONT;
    term.options.fontSize = settings.terminalFontSize;
    term.options.theme = terminalTheme(settings);
    try {
      fitRef.current?.fit();
    } catch {
      /* ignore */
    }
  }, [settings]);

  useEffect(() => {
    if (!active) return;
    const raf = requestAnimationFrame(() => {
      try {
        fitRef.current?.fit();
      } catch {
        /* ignore */
      }
      termRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const onContextMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    const term = termRef.current;
    if (!term) return;
    const sel = term.getSelection();
    if (sel) {
      writeText(sel).catch(() => {});
      term.clearSelection();
    } else {
      readText()
        .then((t) => {
          if (t) invoke("write_terminal", { id, data: t }).catch(() => {});
        })
        .catch(() => {});
    }
  };

  return (
    <div
      className={"term-pane" + (active ? " active" : "")}
      ref={containerRef}
      onContextMenu={onContextMenu}
    />
  );
}

export default memo(TerminalPane);

use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use portable_pty::ChildKiller;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

struct TerminalSession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}

#[derive(Default)]
struct AppState {
    terminals: Mutex<HashMap<u32, TerminalSession>>,
}

#[derive(Clone, Serialize)]
struct OutputPayload {
    id: u32,
    data: String,
}

#[derive(Clone, Serialize)]
struct ExitPayload {
    id: u32,
}

#[derive(Clone, Serialize)]
struct EntryInfo {
    name: String,
    path: String,
    is_dir: bool,
    is_symlink: bool,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Config {
    workspaces: Vec<String>,
    active_workspace: Option<String>,
    terminals: Vec<String>,
    terminal_names: Vec<String>,
    terminal_custom: Vec<bool>,
    terminal_workspaces: Vec<String>,
    active_terminal: usize,
    theme: String,
    accent: String,
    ui_font_family: String,
    ui_font_size: f64,
    terminal_font_family: String,
    terminal_font_size: f64,
    sidebar_width: f64,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            workspaces: Vec::new(),
            active_workspace: None,
            terminals: Vec::new(),
            terminal_names: Vec::new(),
            terminal_custom: Vec::new(),
            terminal_workspaces: Vec::new(),
            active_terminal: 0,
            theme: "dark".into(),
            accent: "#2563eb".into(),
            ui_font_family: String::new(),
            ui_font_size: 13.0,
            terminal_font_family: "JetBrains Mono, Fira Code, DejaVu Sans Mono, monospace".into(),
            terminal_font_size: 13.0,
            sidebar_width: 300.0,
        }
    }
}

fn config_file() -> Result<PathBuf, String> {
    let base = std::env::var("XDG_CONFIG_HOME")
        .ok()
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var("HOME")
                .ok()
                .map(|h| PathBuf::from(h).join(".config"))
        })
        .ok_or_else(|| "Không xác định được thư mục config".to_string())?;
    Ok(base.join("tree").join("config.json"))
}

#[tauri::command]
fn load_config() -> Result<Config, String> {
    let path = config_file()?;
    match fs::read_to_string(&path) {
        Ok(text) => Ok(serde_json::from_str(&text).unwrap_or_default()),
        Err(_) => Ok(Config::default()),
    }
}

#[tauri::command]
fn save_config(config: Config) -> Result<(), String> {
    let path = config_file()?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| e.to_string())
}

#[tauri::command]
fn home_dir() -> Result<String, String> {
    std::env::var("HOME")
        .or_else(|_| std::env::current_dir().map(|p| p.to_string_lossy().to_string()))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_dir(path: String) -> Result<Vec<EntryInfo>, String> {
    let mut entries: Vec<EntryInfo> = fs::read_dir(&path)
        .map_err(|e| format!("{path}: {e}"))?
        .filter_map(|res| res.ok())
        .map(|entry| {
            let meta = entry.metadata().ok();
            let file_type = entry.file_type().ok();
            EntryInfo {
                name: entry.file_name().to_string_lossy().to_string(),
                path: entry.path().to_string_lossy().to_string(),
                is_dir: meta.as_ref().map(|m| m.is_dir()).unwrap_or(false),
                is_symlink: file_type.map(|t| t.is_symlink()).unwrap_or(false),
            }
        })
        .collect();
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}

#[tauri::command]
fn rename_entry(path: String, new_name: String) -> Result<String, String> {
    if new_name.is_empty()
        || new_name == "."
        || new_name == ".."
        || new_name.contains('/')
        || new_name.contains('\\')
    {
        return Err("Tên không hợp lệ".into());
    }
    let src = Path::new(&path);
    let target = src
        .parent()
        .ok_or_else(|| "Không xác định được thư mục cha".to_string())?
        .join(&new_name);
    if target.exists() {
        return Err(format!("Đã tồn tại: {}", target.display()));
    }
    fs::rename(src, &target).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn create_file(dir: String, name: String) -> Result<String, String> {
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
        return Err("Tên không hợp lệ".into());
    }
    let target = Path::new(&dir).join(&name);
    if target.exists() {
        return Err(format!("Đã tồn tại: {}", target.display()));
    }
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    const MAX_BYTES: u64 = 256 * 1024;
    let file = fs::File::open(&path).map_err(|e| format!("{path}: {e}"))?;
    let mut buf = Vec::new();
    file.take(MAX_BYTES)
        .read_to_end(&mut buf)
        .map_err(|e| e.to_string())?;
    if buf.iter().take(1024).any(|&b| b == 0) {
        return Err("File nhị phân, không xem được dạng text".into());
    }
    Ok(String::from_utf8_lossy(&buf).into_owned())
}

#[tauri::command]
fn start_terminal(
    id: u32,
    cwd: Option<String>,
    cols: u16,
    rows: u16,
    shell: Option<String>,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<(), String> {
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows: rows.max(1),
            cols: cols.max(1),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let shell_path = shell
        .or_else(|| std::env::var("SHELL").ok())
        .unwrap_or_else(|| "/bin/bash".to_string());
    let mut cmd = CommandBuilder::new(shell_path);
    if let Some(dir) = cwd {
        if !dir.is_empty() && Path::new(&dir).is_dir() {
            cmd.cwd(dir);
        }
    }
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    drop(pair.slave);

    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let app_handle = app.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app_handle.emit("terminal-output", OutputPayload { id, data });
                }
                Err(_) => break,
            }
        }
        let _ = app_handle.emit("terminal-exit", ExitPayload { id });
    });

    let mut map = state.terminals.lock().unwrap();
    if let Some(mut old) = map.remove(&id) {
        let _ = old.child.kill();
    }
    map.insert(
        id,
        TerminalSession {
            master: pair.master,
            writer,
            child,
        },
    );
    Ok(())
}

#[tauri::command]
fn write_terminal(id: u32, data: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut map = state.terminals.lock().unwrap();
    let session = map.get_mut(&id).ok_or_else(|| "Terminal không tồn tại".to_string())?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| e.to_string())?;
    session.writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn resize_terminal(id: u32, cols: u16, rows: u16, state: State<'_, AppState>) -> Result<(), String> {
    let map = state.terminals.lock().unwrap();
    let session = map.get(&id).ok_or_else(|| "Terminal không tồn tại".to_string())?;
    session
        .master
        .resize(PtySize {
            rows: rows.max(1),
            cols: cols.max(1),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn kill_terminal(id: u32, state: State<'_, AppState>) -> Result<(), String> {
    let mut map = state.terminals.lock().unwrap();
    if let Some(mut session) = map.remove(&id) {
        let _ = session.child.kill();
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("Tree");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_config,
            save_config,
            home_dir,
            list_dir,
            rename_entry,
            create_file,
            read_text_file,
            start_terminal,
            write_terminal,
            resize_terminal,
            kill_terminal
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

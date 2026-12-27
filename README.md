# Tree

Công cụ workspace nhẹ: cây thư mục + terminal tích hợp + preview file/ảnh, viết bằng Tauri v2 (Rust) + React + xterm.js.

## Tính năng (MVP)

- Nhiều workspace (nhiều thư mục) cùng lúc: thanh tab trên topbar, nút `+` để chọn thư mục, `×` để đóng.
- Config được lưu tại `~/.config/tree/config.json` (hoặc `$XDG_CONFIG_HOME/tree/config.json`): danh sách workspace, workspace đang active, danh sách terminal (cwd, tên, workspace gắn với terminal) và terminal active; mở lại app sẽ khôi phục đúng các tab terminal. Terminal gắn với workspace lúc tạo; khi mở lại app, nếu workspace đó không còn trong danh sách thì terminal tự mở tại workspace đang active. Terminal mới luôn mở tại thư mục gốc của workspace active.
- Giao diện: nút **Cài đặt** trên topbar (hoặc sửa tay `config.json` rồi quay lại cửa sổ app để tự áp dụng) gồm `theme` (`dark`/`light`), `accent`, `uiFontFamily`, `uiFontSize`, `terminalFontFamily`, `terminalFontSize`. Thay đổi workspace/terminal trong file chỉ áp dụng khi mở lại app.
- Vùng làm việc chung: mở nhiều file và nhiều terminal dưới dạng tab trong cùng một khung (click để chuyển, `×` để đóng); tab đang mở chiếm toàn bộ không gian.
- Tab: kéo thả để đổi thứ tự; terminal có tên tự cập nhật theo title shell/cwd, double-click vào tab terminal để đổi tên thủ công (để trống rồi Enter để trả về tên tự động); tên được lưu trong config.
- Bộ icon theo loại file (TS/JS/JSON/MD/CSS/HTML/PY/RS/GO/ảnh/...).
- Sidebar kéo thả để đổi kích thước (160–800px), độ rộng được lưu vào `sidebarWidth` trong config.
- Cây thư mục: mở rộng/thu gọn, click file để preview.
- Chuột phải trên file/thư mục: **Copy path**, **Đổi tên**, **Tạo file mới** (thư mục), **Mở terminal tại đây** / **Preview**; nút **+ File** ở đầu cây để tạo file nhanh trong thư mục gốc.
- Preview ảnh (png, jpg, gif, webp, svg, bmp, ico, avif) và file text (tối đa 256KB).
- Nhiều tab terminal trong app:
  - Chuột phải: có selection thì copy, không có thì paste.
  - `Ctrl+Shift+C` / `Ctrl+Shift+V`: copy / paste.
- Nút **+ Terminal** trên thanh tiêu đề; nút **Copy path** copy đường dẫn thư mục gốc.

## Build

Build local cần: Rust, Node 20+, và các gói Linux (Ubuntu/Debian):

```sh
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev libxdo-dev libssl-dev patchelf build-essential
npm install
npm run tauri dev        # chạy thử
npm run tauri build -- --no-bundle
```

## CI (GitHub Actions)

Mỗi lần push lên `main` hoặc tag `v*`, workflow `.github/workflows/build.yml` sẽ:

1. Cài dependencies và build bản release Linux (`--no-bundle`).
2. Upload `tree-linux-x86_64.tar.gz` vào **Actions artifact**.
3. Nếu là tag `v*` thì đính kèm file vào **GitHub Release**.

Tải binary:

```sh
gh run download -n tree-linux-x86_64
tar -xzf tree-linux-x86_64.tar.gz
./tree
```

Bản chạy cần cài runtime của webview: `webkit2gtk-4.1` (trên CachyOS/Arch: `webkit2gtk-4.1`).

import { useEffect, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico", "avif"]);

interface Props {
  path: string | null;
  onToast: (msg: string) => void;
}

export default function PreviewPane({ path, onToast }: Props) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ext = path ? (path.split(".").pop() ?? "").toLowerCase() : "";
  const isImage = IMAGE_EXTS.has(ext);
  const name = path ? path.split("/").pop() : "";

  useEffect(() => {
    setText(null);
    setError(null);
    if (!path || isImage) return;
    let cancelled = false;
    invoke<string>("read_text_file", { path })
      .then((content) => {
        if (!cancelled) setText(content);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [path, isImage]);

  if (!path) {
    return <div className="preview empty">Chọn một file trong cây thư mục để xem</div>;
  }

  const copyPath = async () => {
    try {
      await writeText(path);
      onToast("Đã copy đường dẫn");
    } catch (err) {
      onToast(`Lỗi: ${err}`);
    }
  };

  return (
    <div className="preview">
      <div className="preview-header">
        <span className="preview-name" title={path}>
          {name}
        </span>
        <button onClick={copyPath}>Copy path</button>
      </div>
      <div className="preview-body">
        {isImage ? (
          <img src={convertFileSrc(path)} alt={name} className="preview-image" />
        ) : error ? (
          <div className="preview-error">{error}</div>
        ) : text === null ? (
          <div className="preview-loading">Đang đọc...</div>
        ) : (
          <pre className="preview-text">{text}</pre>
        )}
      </div>
    </div>
  );
}

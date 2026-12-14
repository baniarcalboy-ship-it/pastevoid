import { useCallback, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  FileText,
  FolderOpen,
  ImageIcon,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { languageFromFilename, LANGUAGE_OPTIONS } from "@/lib/highlight";
import {
  formatBytes,
  MAX_IMAGE_BYTES,
  MAX_PASTE_CHARS,
  SUPPORTED_IMAGE_LABEL,
} from "@/lib/void.shared";
import { cn } from "@/lib/utils";

type Mode = "text" | "image";

const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp"];

async function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Re-encode stills to WebP in the browser when that makes them smaller. GIFs keep their animation. */
async function optimize(file: File): Promise<Blob> {
  if (file.type === "image/gif" || file.type === "image/webp" || file.type === "image/avif")
    return file;
  try {
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext("2d")?.drawImage(bmp, 0, 0);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.9));
    return out && out.type === "image/webp" && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

export function Composer() {
  const [mode, setMode] = useState<Mode>("text");
  return (
    <div className="glass-strong relative overflow-hidden rounded-3xl">
      <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
        <div className="flex gap-1 rounded-full bg-background/60 p-1">
          {(
            [
              ["text", "Text", FileText],
              ["image", "Image", ImageIcon],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-all",
                mode === key
                  ? "bg-primary font-medium text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
        <span className="eyebrow hidden sm:block">No account · Kept forever</span>
      </div>
      {mode === "text" ? <TextComposer /> : <ImageComposer />}
    </div>
  );
}

function TextComposer() {
  const navigate = useNavigate();
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("lua");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function openFile(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_PASTE_CHARS * 4) {
      toast.error("That file is too big for a paste.");
      return;
    }
    const text = await f.text();
    if (text.length > MAX_PASTE_CHARS) {
      toast.error("That file is over 2,000,000 characters.");
      return;
    }
    setContent(text);
    if (!title) setTitle(f.name);
    const lang = languageFromFilename(f.name);
    if (lang) setLanguage(lang);
  }

  async function submit() {
    if (!content.trim()) {
      toast.error("Write something first.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/paste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          title: title || undefined,
          language: language === "plain" ? undefined : language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      if (typeof data.editKey === "string")
        sessionStorage.setItem(`void-edit:${data.id}`, data.editKey);
      navigate({ to: "/p/$id", params: { id: data.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:px-5">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled paste"
          maxLength={200}
          className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-subtle"
        />
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-fit rounded-full border bg-background/60 px-3 py-1 font-mono text-xs text-muted-foreground outline-none focus:border-primary"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full border bg-background/60 px-3 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            <FolderOpen className="size-3.5" /> Open file
          </button>
          <input ref={fileRef} type="file" hidden onChange={(e) => openFile(e.target.files?.[0])} />
        </div>
      </div>
      <textarea
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.dataTransfer.files[0]) {
            e.preventDefault();
            openFile(e.dataTransfer.files[0]);
          }
        }}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
        }}
        spellCheck={false}
        placeholder={'-- paste anything into the void\nprint("hello, void")'}
        className="h-64 w-full resize-none bg-transparent px-4 py-4 font-mono text-[13px] leading-relaxed outline-none placeholder:text-subtle sm:h-72 sm:px-5"
      />
      <div className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
        <span className="font-mono text-xs text-subtle">
          {content.length.toLocaleString()} / {MAX_PASTE_CHARS.toLocaleString()}
          <span className="ml-3 hidden sm:inline">⌘↵ to publish</span>
        </span>
        <Button variant="lime" size="pill" onClick={submit} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ArrowUpRight />}
          Publish paste
        </Button>
      </div>
    </div>
  );
}

function ImageComposer() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [optimizeOn, setOptimizeOn] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  const pick = useCallback((f: File | undefined | null) => {
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) {
      toast.error(`${SUPPORTED_IMAGE_LABEL} only.`);
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      toast.error("Images must be 10 MB or less.");
      return;
    }
    setFile(f);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(f);
    });
  }, []);

  async function submit() {
    if (!file) return;
    setBusy(true);
    try {
      const blob = optimizeOn ? await optimize(file) : file;
      const dataUrl = await readAsDataUrl(blob);
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      if (blob.size < file.size)
        toast.success(`Optimized ${formatBytes(file.size)} → ${formatBytes(blob.size)}`);
      if (typeof data.editKey === "string")
        sessionStorage.setItem(`void-image-edit:${data.id}`, data.editKey);
      navigate({ to: "/i/$id", params: { id: data.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files[0]);
        }}
        onPaste={(e) => pick(e.clipboardData.files[0])}
        className={cn(
          "relative m-4 grid h-64 place-items-center overflow-hidden rounded-2xl border border-dashed transition-colors sm:m-5 sm:h-[17rem]",
          dragging ? "border-primary bg-accent" : "border-glass-border",
        )}
      >
        {preview ? (
          <>
            <img
              src={preview}
              alt="Selected upload preview"
              className="max-h-full max-w-full object-contain"
            />
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreview(null);
              }}
              className="glass absolute right-3 top-3 grid size-8 place-items-center rounded-full"
              aria-label="Remove image"
            >
              <X className="size-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex flex-col items-center gap-3 p-6 text-center"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-accent text-primary">
              <UploadCloud className="size-5" />
            </span>
            <span className="text-sm font-medium">Drop, paste or browse</span>
            <span className="font-mono text-xs text-subtle">
              PNG · JPEG · WebP · GIF · AVIF · BMP — up to 10 MB
            </span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          hidden
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>
      <div className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={optimizeOn}
            onChange={(e) => setOptimizeOn(e.target.checked)}
            className="accent-primary"
          />
          <Sparkles className="size-3.5 text-primary" />
          Smart compress
          {file && <span className="font-mono text-subtle">· {formatBytes(file.size)}</span>}
        </label>
        <Button variant="lime" size="pill" onClick={submit} disabled={!file || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ArrowUpRight />}
          Host image
        </Button>
      </div>
    </div>
  );
}

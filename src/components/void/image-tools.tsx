import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { History, KeyRound, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/void/copy-button";
import { formatBytes, MAX_IMAGE_BYTES } from "@/lib/void.shared";

type ImageVersion = { version: number; ext: string; size: number; createdAt: string };

export function ImageTools({ id, version }: { id: string; version: number }) {
  const router = useRouter();
  const [newKey, setNewKey] = useState("");
  const [editKey, setEditKey] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [versions, setVersions] = useState<ImageVersion[]>([]);
  const [historyError, setHistoryError] = useState("");
  useEffect(() => {
    const key = sessionStorage.getItem(`void-image-edit:${id}`);
    if (key) {
      setNewKey(key);
      setEditKey(key);
      sessionStorage.removeItem(`void-image-edit:${id}`);
    }
  }, [id]);
  useEffect(() => {
    const controller = new AbortController();
    setHistoryError("");
    fetch(`/api/image/${id}/versions`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Version history is unavailable.");
        const data = await res.json();
        setVersions(data.versions);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryError("Version history is unavailable.");
      });
    return () => controller.abort();
  }, [id, version]);

  async function save() {
    if (!file || !editKey) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Images must be 10 MB or less.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read this image."));
        reader.readAsDataURL(file);
      });
      const res = await fetch(`/api/image/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, editKey }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error === "forbidden"
            ? "That edit key is not valid."
            : (data.error ?? "Image edit failed."),
        );
      setFile(null);
      await router.invalidate();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image edit failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 border-t pt-6">
      {newKey && (
        <div className="mb-6 min-w-0">
          <p className="eyebrow flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> Edit key · shown once
          </p>
          <code className="mt-3 block break-all font-mono text-xs text-muted-foreground">
            {newKey}
          </code>
          <CopyButton value={newKey} label="Copy key" variant="glass" size="sm" className="mt-3" />
          <p className="mt-2 text-xs text-subtle">Save this key. It cannot be recovered.</p>
        </div>
      )}
      <h2 className="text-lg font-medium">Replace image</h2>
      <label className="mt-4 block text-sm text-muted-foreground" htmlFor="image-edit-key">
        Edit key
      </label>
      <input
        id="image-edit-key"
        type="password"
        autoComplete="off"
        value={editKey}
        onChange={(e) => setEditKey(e.target.value)}
        className="mt-2 w-full min-w-0 rounded-lg border bg-background/70 p-3 font-mono text-xs outline-none focus:border-primary"
      />
      <label className="mt-4 block text-sm text-muted-foreground" htmlFor="replacement-image">
        New image
      </label>
      <input
        id="replacement-image"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
        disabled={busy}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="mt-2 w-full min-w-0 text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-foreground"
      />
      {file && (
        <p className="mt-2 break-all font-mono text-xs text-subtle">
          {file.name} · {formatBytes(file.size)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        variant="lime"
        className="mt-4 w-full"
        onClick={save}
        disabled={busy || !file || !editKey}
      >
        <Save />
        {busy ? "Saving…" : "Save new version"}
      </Button>
      <h2 className="mt-8 flex items-center gap-2 text-lg font-medium">
        <History className="size-4 text-primary" /> Version history
      </h2>
      {historyError && <p className="mt-3 text-sm text-destructive">{historyError}</p>}
      <ul className="mt-3 divide-y border-y">
        {versions.map((v) => (
          <li key={v.version}>
            <a
              href={`/img/${id}@${v.version}.${v.ext}`}
              target="_blank"
              rel="noreferrer"
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-primary"
            >
              <span className="font-mono">
                v{v.version}
                {v.version === version ? " · current" : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                {v.ext.toUpperCase()} · {formatBytes(v.size)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

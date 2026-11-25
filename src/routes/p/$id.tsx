import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Download, FileCode2, KeyRound, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/void/copy-button";
import { PageShell } from "@/components/void/site-chrome";
import { highlight } from "@/lib/highlight";
import { fetchPaste } from "@/lib/void.functions";
import { formatBytes, MAX_PASTE_CHARS } from "@/lib/void.shared";

const DISPLAY_LIMIT = 300_000;

export const Route = createFileRoute("/p/$id")({
  loader: ({ params }) => fetchPaste({ data: { id: params.id } }),
  head: ({ loaderData }) => {
    const title = loaderData?.title || `Paste ${loaderData?.id ?? ""}`;
    const desc = loaderData
      ? `${formatBytes(loaderData.size_bytes)} ${loaderData.language ?? "text"} paste on PasteVoid.`
      : "Paste on PasteVoid.";
    return {
      meta: [
        { title: `${title} — PasteVoid` },
        { name: "description", content: desc },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: `${title} — PasteVoid` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  notFoundComponent: Missing,
  component: PastePage,
});

function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

function PastePage() {
  const paste = Route.useLoaderData();
  const router = useRouter();
  const origin = useOrigin();
  const [editKey, setEditKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(paste.content);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    const key = sessionStorage.getItem(`void-edit:${paste.id}`);
    if (key) {
      setEditKey(key);
      sessionStorage.removeItem(`void-edit:${paste.id}`);
    }
  }, [paste.id]);
  useEffect(() => setDraft(paste.content), [paste.content]);

  async function saveEdit() {
    if (!editKey) return;
    setSaving(true);
    setSaveError("");
    try {
      const res = await fetch(`/api/paste/${paste.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft, editKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Edit failed");
      setEditing(false);
      await router.invalidate();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Edit failed");
    } finally {
      setSaving(false);
    }
  }
  const truncated = paste.content.length > DISPLAY_LIMIT;
  const shown = truncated ? paste.content.slice(0, DISPLAY_LIMIT) : paste.content;
  const { html, language } = useMemo(
    () => highlight(shown, paste.language),
    [shown, paste.language],
  );
  const lines = useMemo(() => shown.split("\n").length, [shown]);
  const rawPath = `/raw/${paste.id}`;
  const rawUrl = `${origin}${rawPath}`;
  const created = new Date(paste.created_at);

  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-5 pt-12 sm:pt-16">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> New paste
        </Link>

        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 animate-rise">
            <p className="eyebrow">
              Paste ·{" "}
              <span className="normal-case tracking-normal text-foreground">{paste.id}</span>
            </p>
            <h1 className="mt-3 break-words text-4xl font-semibold leading-[1] tracking-[-0.035em] sm:text-5xl">
              {paste.title || (
                <span className="font-display font-normal italic text-muted-foreground">
                  Untitled
                </span>
              )}
            </h1>
            <div className="mt-4 flex flex-wrap gap-2 font-mono text-xs">
              {[
                language,
                `v${paste.version}`,
                `${lines.toLocaleString()} lines`,
                formatBytes(paste.size_bytes),
                created.toLocaleDateString(undefined, { dateStyle: "medium" }),
              ].map((t) => (
                <span key={t} className="rounded-full border px-2.5 py-1 text-muted-foreground">
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={paste.content} label="Copy code" variant="lime" size="pill" />
            <CopyButton value={rawUrl} label="Copy raw link" variant="glass" size="pill" />
            <Button variant="glass" size="pill" asChild>
              <a href={rawPath} target="_blank" rel="noreferrer">
                <FileCode2 /> Raw
              </a>
            </Button>
            <Button variant="glass" size="pill" asChild>
              <a href={rawPath} download={`${paste.id}.txt`}>
                <Download /> Download
              </a>
            </Button>
          </div>
        </div>

        {editKey && (
          <div className="glass mt-8 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="eyebrow flex items-center gap-2">
                  <KeyRound className="size-3.5 text-primary" /> Edit key · shown once
                </p>
                <code className="mt-2 block truncate font-mono text-sm text-muted-foreground">
                  {editKey}
                </code>
                <p className="mt-2 text-xs text-subtle">
                  Save it now. You need it for edits and named aliases; we cannot recover it.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <CopyButton value={editKey} label="Copy key" variant="glass" size="pill" />
                <Button variant="lime" size="pill" onClick={() => setEditing((value) => !value)}>
                  {editing ? "Close editor" : "Edit paste"}
                </Button>
              </div>
            </div>
            {editing && (
              <div className="mt-5 border-t pt-5">
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={MAX_PASTE_CHARS}
                  spellCheck={false}
                  className="h-72 w-full resize-y rounded-2xl border bg-background/70 p-4 font-mono text-[13px] leading-relaxed outline-none focus:border-primary"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm text-destructive">{saveError}</span>
                  <Button variant="lime" size="pill" onClick={saveEdit} disabled={saving}>
                    <Save /> {saving ? "Saving…" : "Save new version"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="glass-strong mt-8 overflow-hidden rounded-3xl">
          <div className="flex items-center gap-2 border-b px-5 py-3">
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-muted" />
            <span className="size-2.5 rounded-full bg-primary" />
            <span className="ml-3 truncate font-mono text-xs text-subtle">{rawUrl || rawPath}</span>
          </div>
          <div className="flex max-h-[75vh] overflow-auto">
            <pre
              aria-hidden
              className="select-none border-r px-4 py-5 text-right font-mono text-[13px] leading-relaxed text-subtle"
            >
              {Array.from({ length: Math.min(lines, 20000) }, (_, i) => i + 1).join("\n")}
            </pre>
            <pre className="min-w-0 flex-1 px-5 py-5 font-mono text-[13px] leading-relaxed">
              <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
            </pre>
          </div>
          {truncated && (
            <div className="border-t px-5 py-3 text-sm text-muted-foreground">
              Showing the first {DISPLAY_LIMIT.toLocaleString()} characters.{" "}
              <a href={rawPath} className="text-primary underline-offset-4 hover:underline">
                Open raw
              </a>{" "}
              for the full paste.
            </div>
          )}
        </div>

        <div className="glass mt-6 rounded-2xl p-5">
          <p className="eyebrow">Run in Roblox</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-sm text-muted-foreground">
              <span className="text-primary">loadstring</span>(game:HttpGet("{rawUrl || rawPath}
              "))()
            </code>
            <CopyButton
              value={`loadstring(game:HttpGet("${rawUrl}"))()`}
              label="Copy"
              variant="glass"
              size="sm"
            />
          </div>
        </div>
      </section>
    </PageShell>
  );
}

function Missing() {
  return (
    <PageShell>
      <section className="mx-auto max-w-3xl px-5 pt-28 text-center">
        <p className="eyebrow">404</p>
        <h1 className="mt-4 text-5xl font-semibold tracking-[-0.035em]">
          Lost to the <span className="font-display font-normal italic text-primary">void.</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          This paste doesn't exist. Check the link and try again.
        </p>
        <Button variant="lime" size="xl" className="mt-8" asChild>
          <Link to="/">
            <Plus /> Create a paste
          </Link>
        </Button>
      </section>
    </PageShell>
  );
}

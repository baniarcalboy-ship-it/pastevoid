import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CopyButton } from "@/components/void/copy-button";
import { PageShell } from "@/components/void/site-chrome";

export const Route = createFileRoute("/docs")({
  head: () => ({
    meta: [
      { title: "API reference — PasteVoid" },
      {
        name: "description",
        content:
          "PasteVoid HTTP API: create pastes, fetch raw text, upload images. JSON, CORS-open, no auth.",
      },
      { property: "og:title", content: "API reference — PasteVoid" },
      {
        property: "og:description",
        content:
          "PasteVoid HTTP API: create pastes, fetch raw text, upload images. JSON, CORS-open, no auth.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Docs,
});

type Endpoint = {
  id: string;
  method: "GET" | "POST";
  path: string;
  summary: string;
  notes: string[];
  request?: string;
  response: string;
  curl: (o: string) => string;
};

const ENDPOINTS: Endpoint[] = [
  {
    id: "paste",
    method: "POST",
    path: "/api/paste",
    summary: "Create an immutable text paste.",
    notes: [
      "content is required: 1 – 2,000,000 characters, not whitespace-only.",
      "title and language are optional.",
      'Errors return HTTP 400 with { "error": "…" }. Limit: 30 uploads / minute / IP.',
    ],
    request: `{
  "content": "print('hello, void')",
  "title": "optional",
  "language": "lua"
}`,
    response: `{
  "id": "ab12Cd34Ef",
  "rawUrl": "https://HOST/raw/ab12Cd34Ef",
  "url": "https://HOST/p/ab12Cd34Ef",
  "pasteUrl": "https://HOST/p/ab12Cd34Ef",
  "link": "https://HOST/p/ab12Cd34Ef"
}`,
    curl: (o) => `curl -X POST ${o}/api/paste \\
  -H "Content-Type: application/json" \\
  -d '{"content":"print(\\"hi\\")","language":"lua"}'`,
  },
  {
    id: "raw",
    method: "GET",
    path: "/raw/:id",
    summary: "The exact original text, byte-for-byte.",
    notes: [
      "Content-Type: text/plain; charset=utf-8 — no HTML, no redirects.",
      "Cache-Control: public, max-age=31536000, immutable · X-Content-Type-Options: nosniff.",
      'Unknown IDs return 404 { "error": "not found" }.',
    ],
    response: `print('hello, void')`,
    curl: (o) => `curl ${o}/raw/ab12Cd34Ef`,
  },
  {
    id: "page",
    method: "GET",
    path: "/p/:id",
    summary: "Human-friendly paste page with syntax highlighting and copy buttons.",
    notes: ["All paste content is escaped before rendering."],
    response: `<!doctype html> … `,
    curl: (o) => `open ${o}/p/ab12Cd34Ef`,
  },
  {
    id: "upload",
    method: "POST",
    path: "/api/upload-image",
    summary: "Upload a PNG, JPEG, WebP, GIF, AVIF or BMP up to 10 MB.",
    notes: [
      "Send { image } or { imageBase64, mimeType }.",
      "Accepts data URLs with or without the data: prefix, or raw base64 (mimeType defaults to image/png).",
      "Unsupported types → 400. Over 10 MB → 413. Limit: 30 image uploads / minute / IP.",
    ],
    request: `{ "image": "data:image/png;base64,iVBORw0KGgo…" }
// or
{ "imageBase64": "iVBORw0KGgo…", "mimeType": "image/png" }`,
    response: `{
  "directUrl": "https://HOST/img/ab12Cd34Ef.png",
  "imageUrl":  "https://HOST/img/ab12Cd34Ef.png",
  "url":       "https://HOST/img/ab12Cd34Ef.png",
  "rawUrl":    "https://HOST/img/ab12Cd34Ef.png"
}`,
    curl: (o) => `curl -X POST ${o}/api/upload-image \\
  -H "Content-Type: application/json" \\
  -d "{\\"image\\":\\"data:image/png;base64,$(base64 -w0 shot.png)\\"}"`,
  },
  {
    id: "img",
    method: "GET",
    path: "/img/:id.:ext",
    summary: "The hosted image, served directly with its image content type.",
    notes: [
      "Public, CORS *, immutable caching — fetchable by AI vision models.",
      "Human page: /i/:id",
    ],
    response: `<binary image/png>`,
    curl: (o) => `curl -o out.png ${o}/img/ab12Cd34Ef.png`,
  },
  {
    id: "health",
    method: "GET",
    path: "/api/health",
    summary: "Uptime probe.",
    notes: [
      "uptime is seconds since the database process started.",
      "Returns 503 with ok: false if storage is unreachable. Never cached.",
    ],
    response: `{ "ok": true, "uptime": 1234, "db": true }`,
    curl: (o) => `curl ${o}/api/health`,
  },
];

function Block({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border bg-background/70">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <span className="eyebrow">{label}</span>
        <CopyButton value={code} variant="ghost" size="sm" label="" aria-label={`Copy ${label}`} />
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed text-muted-foreground">
        {code}
      </pre>
    </div>
  );
}

function Docs() {
  const [origin, setOrigin] = useState("https://your-host");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-5 pt-16 sm:pt-24">
        <p className="eyebrow">03 — Reference</p>
        <h1 className="mt-5 max-w-3xl text-5xl font-semibold leading-[0.95] tracking-[-0.045em] sm:text-7xl">
          The <span className="font-display font-normal italic text-lime-gradient">API</span>, in
          full.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Plain JSON over HTTPS. Every response carries{" "}
          <code className="font-mono text-foreground">Access-Control-Allow-Origin: *</code>. No
          keys, no cookies, no redirects.
        </p>
        <div className="glass mt-8 inline-flex max-w-full items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5">
          <span className="eyebrow">Base</span>
          <code className="truncate font-mono text-sm">{origin}</code>
          <CopyButton value={origin} variant="lime" size="sm" className="rounded-full" />
        </div>
      </section>

      <section className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-10 px-5 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="hidden lg:block">
          <ul className="sticky top-28 space-y-1 font-mono text-sm">
            {ENDPOINTS.map((e) => (
              <li key={e.id}>
                <a
                  href={`#${e.id}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <span className={e.method === "POST" ? "text-primary" : "text-subtle"}>
                    {e.method}
                  </span>
                  <span className="truncate">{e.path}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          {ENDPOINTS.map((e, i) => (
            <article
              key={e.id}
              id={e.id}
              className="glass-strong min-w-0 scroll-mt-28 rounded-3xl p-5 sm:p-8"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-subtle">0{i + 1}</span>
                <span
                  className={
                    e.method === "POST"
                      ? "rounded-full bg-primary px-2.5 py-0.5 font-mono text-xs font-semibold text-primary-foreground"
                      : "rounded-full border px-2.5 py-0.5 font-mono text-xs text-foreground"
                  }
                >
                  {e.method}
                </span>
                <code className="font-mono text-lg font-medium break-all">{e.path}</code>
              </div>
              <p className="mt-4 text-xl font-medium tracking-tight">{e.summary}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {e.notes.map((n) => (
                  <li key={n} className="flex gap-2">
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
                    {n}
                  </li>
                ))}
              </ul>
              <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
                {e.request && <Block label="Request" code={e.request} />}
                <Block label="Response" code={e.response.replaceAll("https://HOST", origin)} />
                <div className={e.request ? "min-w-0 md:col-span-2" : "min-w-0"}>
                  <Block label="curl" code={e.curl(origin)} />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </PageShell>
  );
}

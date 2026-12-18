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
          "PasteVoid HTTP API: editable, versioned pastes and images, stable aliases and image packs.",
      },
      { property: "og:title", content: "API reference — PasteVoid" },
      {
        property: "og:description",
        content:
          "PasteVoid HTTP API: editable, versioned pastes and images, stable aliases and image packs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Docs,
});

type Endpoint = {
  id: string;
  method: "GET" | "POST" | "PUT";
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
    summary: "Create a paste and its first permanent version.",
    notes: [
      "content is required: 1–2,000,000 characters, not whitespace-only. title and language are optional.",
      "editKey is returned only here. Save it to edit the paste or create an alias; only its hash is stored.",
      'Errors return HTTP 400 with { "error": "…" }. Limit: 30 uploads / minute / IP.',
    ],
    request: `{
  "content": "print('hello, void')",
  "title": "optional",
  "language": "lua"
}`,
    response: `{
  "id": "ab12Cd34Ef",
  "editKey": "vJ3mQ8rL2sN5pK9xC4tW7yH1aF6bD0gR3eU8iO2zX5",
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
    id: "edit-paste",
    method: "PUT",
    path: "/api/paste/:id",
    summary: "Replace a paste's latest content and create the next version.",
    notes: [
      "Send the paste's editKey. Versions start at 1 and increase once per successful update.",
      'Wrong or missing keys return 403 { "error": "forbidden" }. The old version remains available.',
      "Limit: 30 edits / minute / IP.",
    ],
    request: `{
  "content": "print('newest version')",
  "editKey": "YOUR_PASTE_EDIT_KEY"
}`,
    response: `{
  "id": "ab12Cd34Ef",
  "version": 2,
  "rawUrl": "https://HOST/raw/ab12Cd34Ef"
}`,
    curl: (o) => `curl -X PUT ${o}/api/paste/ab12Cd34Ef \\
  -H "Content-Type: application/json" \\
  -d '{"content":"print(\\"newest\\")","editKey":"YOUR_PASTE_EDIT_KEY"}'`,
  },
  {
    id: "raw",
    method: "GET",
    path: "/raw/:id",
    summary: "The latest text, byte-for-byte.",
    notes: [
      "Content-Type: text/plain; charset=utf-8 — no HTML, cookies or redirects.",
      "Cache-Control: public, max-age=60 · updates appear within a minute.",
      'Unknown IDs return 404 { "error": "not found" }. Reads are not rate limited.',
    ],
    response: `print('newest version')`,
    curl: (o) => `curl ${o}/raw/ab12Cd34Ef`,
  },
  {
    id: "raw-version",
    method: "GET",
    path: "/raw/:id@:version",
    summary: "One old version, unchanged forever.",
    notes: [
      "Version numbers start at 1. The response is the exact text stored for that version.",
      "Cache-Control: public, max-age=31536000, immutable · no redirects.",
      "Unknown paste IDs or versions return 404 JSON.",
    ],
    response: `print('hello, void')`,
    curl: (o) => `curl '${o}/raw/ab12Cd34Ef@1'`,
  },
  {
    id: "versions",
    method: "GET",
    path: "/api/paste/:id/versions",
    summary: "List every stored paste version, oldest first.",
    notes: [
      "size is the UTF-8 size in bytes; createdAt is an ISO 8601 timestamp.",
      "Public, unlimited reads with no cookies or authentication.",
    ],
    response: `{
  "id": "ab12Cd34Ef",
  "versions": [
    { "version": 1, "createdAt": "2026-11-25T10:00:00Z", "size": 21 },
    { "version": 2, "createdAt": "2026-11-25T10:05:00Z", "size": 24 }
  ]
}`,
    curl: (o) => `curl ${o}/api/paste/ab12Cd34Ef/versions`,
  },
  {
    id: "alias-create",
    method: "POST",
    path: "/api/alias",
    summary: "Claim a stable, human-readable name for a paste.",
    notes: [
      "name is 3–40 characters: lowercase a–z, numbers and hyphens. Names are first come, first served.",
      "editKey must belong to target. The same key also authorizes future alias re-pointing — save it.",
      "Conflicts return 409; wrong keys return 403. Limit: 30 alias writes / minute / IP.",
    ],
    request: `{
  "name": "voidhub-ui",
  "target": "ab12Cd34Ef",
  "editKey": "YOUR_PASTE_EDIT_KEY"
}`,
    response: `{
  "name": "voidhub-ui",
  "target": "ab12Cd34Ef",
  "url": "https://HOST/r/voidhub-ui",
  "rawUrl": "https://HOST/r/voidhub-ui"
}`,
    curl: (o) => `curl -X POST ${o}/api/alias \\
  -H "Content-Type: application/json" \\
  -d '{"name":"voidhub-ui","target":"ab12Cd34Ef","editKey":"YOUR_PASTE_EDIT_KEY"}'`,
  },
  {
    id: "alias-update",
    method: "PUT",
    path: "/api/alias/:name",
    summary: "Re-point an existing alias to another paste.",
    notes: [
      "Use the editKey supplied when the alias was created; target must be an existing paste ID.",
      'Wrong or missing keys return 403 { "error": "forbidden" }.',
      "The public /r/:name URL does not change. Limit: 30 alias writes / minute / IP.",
    ],
    request: `{
  "target": "new98PasteID",
  "editKey": "THE_ALIAS_EDIT_KEY"
}`,
    response: `{
  "name": "voidhub-ui",
  "target": "new98PasteID",
  "url": "https://HOST/r/voidhub-ui",
  "rawUrl": "https://HOST/r/voidhub-ui"
}`,
    curl: (o) => `curl -X PUT ${o}/api/alias/voidhub-ui \\
  -H "Content-Type: application/json" \\
  -d '{"target":"new98PasteID","editKey":"THE_ALIAS_EDIT_KEY"}'`,
  },
  {
    id: "alias-read",
    method: "GET",
    path: "/r/:name",
    summary: "The target paste's latest raw text through a stable name.",
    notes: [
      "Served directly as text/plain with no redirects, cookies or JavaScript.",
      "Cache-Control: public, max-age=60. Target edits and alias re-points appear within a minute.",
    ],
    response: `print('newest version')`,
    curl: (o) => `curl ${o}/r/voidhub-ui`,
  },
  {
    id: "pack-create",
    method: "POST",
    path: "/api/pack",
    summary: "Create a named, versioned collection of direct image files.",
    notes: [
      "Send 1–40 images. Each image is PNG, JPEG, WebP, GIF, AVIF or BMP and at most 2 MB.",
      "Each file must be a unique safe filename, 1–120 characters: letters, numbers, dots, underscores or hyphens.",
      "Save editKey — it is returned only once. Limit: 30 pack writes / minute / IP.",
    ],
    request: `{
  "name": "weather",
  "images": [
    { "file": "snow-1.png", "imageBase64": "iVBORw0KGgo…", "mimeType": "image/png" }
  ]
}`,
    response: `{
  "id": "pk18Lm42Qx",
  "editKey": "bH8kL2mQ4vR7nS1pD6fG9jK3xC5tY0wZ2aB7eU4iO6",
  "manifestUrl": "https://HOST/pack/pk18Lm42Qx/manifest.json"
}`,
    curl: (o) => `curl -X POST ${o}/api/pack \\
  -H "Content-Type: application/json" \\
  -d "{\\"name\\":\\"weather\\",\\"images\\":[{\\"file\\":\\"snow-1.png\\",\\"imageBase64\\":\\"$(base64 -w0 snow-1.png)\\",\\"mimeType\\":\\"image/png\\"}]}"`,
  },
  {
    id: "pack-update",
    method: "PUT",
    path: "/api/pack/:id",
    summary: "Add or replace pack files and increment its version.",
    notes: [
      "Send the pack's editKey and 1–40 images with the same 2 MB per-image limit.",
      "Matching filenames are replaced; new filenames are added; omitted files stay in the pack.",
      "Wrong or missing keys return 403. Limit: 30 pack writes / minute / IP.",
    ],
    request: `{
  "editKey": "YOUR_PACK_EDIT_KEY",
  "images": [
    { "file": "snow-1.png", "imageBase64": "iVBORw0KGgo…", "mimeType": "image/png" }
  ]
}`,
    response: `{
  "id": "pk18Lm42Qx",
  "version": 2,
  "manifestUrl": "https://HOST/pack/pk18Lm42Qx/manifest.json"
}`,
    curl: (o) => `curl -X PUT ${o}/api/pack/pk18Lm42Qx \\
  -H "Content-Type: application/json" \\
  -d "{\\"editKey\\":\\"YOUR_PACK_EDIT_KEY\\",\\"images\\":[{\\"file\\":\\"snow-1.png\\",\\"imageBase64\\":\\"$(base64 -w0 snow-1.png)\\",\\"mimeType\\":\\"image/png\\"}]}"`,
  },
  {
    id: "pack-manifest",
    method: "GET",
    path: "/pack/:id/manifest.json",
    summary: "The pack's current version and complete file manifest.",
    notes: [
      "width and height are pixels when the format exposes them; bytes is the exact file size.",
      "sha256 is the lowercase hex digest of the exact uploaded bytes.",
      "Public, unlimited reads. Cache-Control: public, max-age=60.",
    ],
    response: `{
  "id": "pk18Lm42Qx",
  "version": 1,
  "files": [
    {
      "file": "snow-1.png",
      "url": "https://HOST/pack/pk18Lm42Qx/snow-1.png",
      "width": 1920,
      "height": 1080,
      "bytes": 48291,
      "sha256": "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae"
    }
  ]
}`,
    curl: (o) => `curl ${o}/pack/pk18Lm42Qx/manifest.json`,
  },
  {
    id: "pack-file",
    method: "GET",
    path: "/pack/:id/:file",
    summary: "One pack image with its real image Content-Type and exact uploaded bytes.",
    notes: [
      "No redirects, cookies, authentication or JavaScript. CORS is open.",
      "Cache-Control: public, max-age=60 so replacements appear within a minute.",
    ],
    response: `<binary image/png>`,
    curl: (o) => `curl -o snow-1.png ${o}/pack/pk18Lm42Qx/snow-1.png`,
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
      "Send { image } or { imageBase64, mimeType }. Data URLs and raw base64 are accepted.",
      "Unsupported types → 400. Over 10 MB → 413. Limit: 30 image uploads / minute / IP.",
      "Each upload gets a separate ID and one-time editKey; identical bytes share storage, never edit rights.",
    ],
    request: `{ "image": "data:image/png;base64,iVBORw0KGgo…" }
// or
{ "imageBase64": "iVBORw0KGgo…", "mimeType": "image/png" }`,
    response: `{
  "id": "ab12Cd34Ef",
  "editKey": "YOUR_ONE_TIME_IMAGE_EDIT_KEY",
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
      "Public, CORS *, Cache-Control: public, max-age=60 — fetchable by AI vision models.",
      "Existing links keep serving the latest image even when its format changes; Content-Type reflects the actual bytes.",
      "Human page: /i/:id",
    ],
    response: `<binary image/png>`,
    curl: (o) => `curl -o out.png ${o}/img/ab12Cd34Ef.png`,
  },
  {
    id: "image-edit",
    method: "PUT",
    path: "/api/image/:id",
    summary: "Replace an image and keep every previous version.",
    notes: [
      "Use the image's editKey and the same image payload as upload. Maximum 10 MB; 30 edits / minute / IP.",
      "Versions start at 1 and increase atomically. Wrong or missing keys return 403; unknown IDs return 404.",
      "Older uploads without an edit key remain readable but cannot be claimed or edited.",
    ],
    request: `{ "imageBase64": "iVBORw0KGgo…", "mimeType": "image/png", "editKey": "YOUR_IMAGE_EDIT_KEY" }`,
    response: `{ "id": "ab12Cd34Ef", "version": 2, "directUrl": "https://HOST/img/ab12Cd34Ef.png" }`,
    curl: (o) =>
      `curl -X PUT ${o}/api/image/ab12Cd34Ef -H "Content-Type: application/json" -d "{\\"imageBase64\\":\\"$(base64 -w0 shot.png)\\",\\"mimeType\\":\\"image/png\\",\\"editKey\\":\\"YOUR_IMAGE_EDIT_KEY\\"}"`,
  },
  {
    id: "image-versions",
    method: "GET",
    path: "/api/image/:id/versions",
    summary: "List permanent image versions, oldest first.",
    notes: [
      "Public, unlimited reads. size is bytes; createdAt is an ISO timestamp; ext gives the version's file extension.",
    ],
    response: `{ "id": "ab12Cd34Ef", "versions": [{ "version": 1, "createdAt": "2026-11-25T10:00:00Z", "size": 68, "ext": "png", "width": 1, "height": 1 }] }`,
    curl: (o) => `curl ${o}/api/image/ab12Cd34Ef/versions`,
  },
  {
    id: "image-version",
    method: "GET",
    path: "/img/:id@:version.:ext",
    summary: "Exact bytes of a numbered image version, unchanged forever.",
    notes: [
      "Use that version's extension. Unknown IDs, versions or mismatched extensions return 404 JSON.",
      "Cache-Control: public, max-age=31536000, immutable. No redirects, cookies or authentication.",
    ],
    response: `<binary image/png>`,
    curl: (o) => `curl -o original.png '${o}/img/ab12Cd34Ef@1.png'`,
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
          accounts, cookies or redirects. Public reads are unlimited; secret edit keys guard writes.
        </p>
        <div className="glass mt-8 inline-flex max-w-full items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5">
          <span className="eyebrow">Base</span>
          <code className="truncate font-mono text-sm">{origin}</code>
          <CopyButton value={origin} variant="lime" size="sm" className="rounded-full" />
        </div>
      </section>

      <section className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-10 px-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="hidden lg:block">
          <ul className="sticky top-28 max-h-[75vh] space-y-1 overflow-y-auto pr-2 font-mono text-sm">
            {ENDPOINTS.map((e) => (
              <li key={e.id}>
                <a
                  href={`#${e.id}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <span className={e.method === "GET" ? "text-subtle" : "text-primary"}>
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
                <span className="font-mono text-xs text-subtle">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={
                    e.method === "GET"
                      ? "rounded-full border px-2.5 py-0.5 font-mono text-xs text-foreground"
                      : "rounded-full bg-primary px-2.5 py-0.5 font-mono text-xs font-semibold text-primary-foreground"
                  }
                >
                  {e.method}
                </span>
                <code className="break-all font-mono text-lg font-medium">{e.path}</code>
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

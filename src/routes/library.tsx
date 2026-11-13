import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, FileText, ImageIcon, Search } from "lucide-react";
import { PageShell } from "@/components/void/site-chrome";
import { fetchLibrary } from "@/lib/void.functions";
import { formatBytes } from "@/lib/void.shared";
import { cn } from "@/lib/utils";

type LibrarySearch = {
  tab?: "pastes" | "images" | undefined;
  q?: string | undefined;
  page?: number | undefined;
  lang?: string | undefined;
};

const LANG_CHIPS = [
  "",
  "lua",
  "luau",
  "javascript",
  "typescript",
  "python",
  "json",
  "html",
  "bash",
  "csharp",
  "cpp",
  "sql",
];

export const Route = createFileRoute("/library")({
  validateSearch: (s: Record<string, unknown>): LibrarySearch => ({
    tab: s["tab"] === "images" ? "images" : undefined,
    q: typeof s["q"] === "string" && s["q"].trim() ? s["q"].slice(0, 100) : undefined,
    page: Number(s["page"]) > 0 ? Math.floor(Number(s["page"])) : undefined,
    lang: typeof s["lang"] === "string" && s["lang"] ? s["lang"].slice(0, 32) : undefined,
  }),
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? "pastes",
    q: search.q ?? "",
    page: search.page ?? 0,
    lang: search.lang ?? "",
  }),
  loader: ({ deps }) => fetchLibrary({ data: deps }),
  head: () => ({
    meta: [
      { title: "Library — PasteVoid" },
      { name: "description", content: "Browse every paste and image stored in PasteVoid." },
      { property: "og:title", content: "Library — PasteVoid" },
      { property: "og:description", content: "Browse every paste and image stored in PasteVoid." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: LibraryError,
  notFoundComponent: LibraryError,
  component: Library,
});

function shortDate(iso: string) {
  return iso.slice(0, 10);
}

function Library() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/library" });
  const tab = search.tab ?? "pastes";
  const page = search.page ?? 0;
  const [q, setQ] = useState(search.q ?? "");

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q.trim())
        navigate({
          search: (prev) => ({ ...prev, q: q.trim() || undefined, page: undefined }),
          replace: true,
        });
    }, 350);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-5 pt-16 sm:pt-24">
        <p className="eyebrow">04 — Archive</p>
        <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <h1 className="text-5xl font-semibold leading-[0.95] tracking-[-0.045em] sm:text-7xl">
            The <span className="font-display font-normal italic text-lime-gradient">library.</span>
          </h1>
          <p className="max-w-sm text-muted-foreground">
            Everything that's gone into the void, newest first. Search by title, ID or the first
            lines of code.
          </p>
        </div>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="glass flex w-fit gap-1 rounded-full p-1">
            {(
              [
                ["pastes", "Pastes", FileText],
                ["images", "Images", ImageIcon],
              ] as const
            ).map(([key, label, Icon]) => (
              <Link
                key={key}
                to="/library"
                search={{ tab: key === "images" ? "images" : undefined }}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-all",
                  tab === key
                    ? "bg-primary font-medium text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {label}
                {tab === key && (
                  <span className="font-mono text-xs opacity-70">
                    {data.total.toLocaleString()}
                  </span>
                )}
              </Link>
            ))}
          </div>
          <label className="glass flex h-11 w-full items-center gap-2 rounded-full px-4 sm:w-80">
            <Search className="size-4 text-subtle" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tab === "images" ? "Search by ID…" : "Search title, ID or code…"}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
            />
          </label>
        </div>

        {tab === "pastes" && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {LANG_CHIPS.map((l) => (
              <Link
                key={l || "all"}
                to="/library"
                search={(prev) => ({ ...prev, lang: l || undefined, page: undefined })}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1 font-mono text-xs transition-colors",
                  (search.lang ?? "") === l
                    ? "border-primary text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l || "all"}
              </Link>
            ))}
          </div>
        )}

        <div className="mt-8">
          {data.total === 0 ? (
            <div className="glass grid place-items-center rounded-3xl px-6 py-20 text-center">
              <p className="font-display text-4xl italic">Nothing here yet.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {search.q || search.lang
                  ? "No matches — try another search."
                  : "Uploads will show up here as soon as they arrive."}
              </p>
              <Link
                to="/"
                className="mt-6 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground glow"
              >
                Create one
              </Link>
            </div>
          ) : tab === "pastes" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.pastes.map((p) => (
                <Link
                  key={p.id}
                  to="/p/$id"
                  params={{ id: p.id }}
                  className="glass group flex min-w-0 flex-col overflow-hidden rounded-3xl transition-all hover:-translate-y-0.5 hover:border-primary/50"
                >
                  <div className="flex items-start justify-between gap-3 px-5 pt-5">
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold tracking-tight">
                        {p.title || (
                          <span className="font-display text-lg font-normal italic text-muted-foreground">
                            Untitled
                          </span>
                        )}
                      </h2>
                      <p className="mt-0.5 font-mono text-xs text-subtle">{p.id}</p>
                    </div>
                    <span className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] text-primary">
                      {p.language ?? "text"}
                    </span>
                  </div>
                  <pre className="mx-5 mt-4 h-28 overflow-hidden rounded-xl border bg-background/70 px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-muted-foreground [mask-image:linear-gradient(to_bottom,black_60%,transparent)]">
                    {(p.preview ?? "").split("\n").slice(0, 8).join("\n")}
                  </pre>
                  <div className="mt-auto flex items-center justify-between px-5 py-4 font-mono text-[11px] text-subtle">
                    <span>
                      {p.line_count ? `${p.line_count.toLocaleString()} lines · ` : ""}
                      {formatBytes(p.size_bytes)}
                    </span>
                    <span>{shortDate(p.created_at)}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.images.map((img) => (
                <Link
                  key={img.id}
                  to="/i/$id"
                  params={{ id: img.id }}
                  className="glass group relative aspect-square overflow-hidden rounded-2xl transition-all hover:border-primary/50"
                >
                  <img
                    src={`/img/${img.id}.${img.ext}`}
                    alt={`Image ${img.id}`}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-2 bottom-2 flex items-center justify-between rounded-xl bg-background/80 px-2.5 py-1.5 font-mono text-[10.5px] text-muted-foreground backdrop-blur-md">
                    <span className="uppercase text-primary">{img.ext}</span>
                    <span>
                      {img.width && img.height
                        ? `${img.width}×${img.height}`
                        : formatBytes(img.size_bytes)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {pages > 1 && (
          <nav className="mt-10 flex items-center justify-center gap-3 font-mono text-sm">
            <Link
              to="/library"
              search={(prev) => ({ ...prev, page: page - 1 > 0 ? page - 1 : undefined })}
              disabled={page === 0}
              className={cn(
                "glass grid size-10 place-items-center rounded-full",
                page === 0 && "pointer-events-none opacity-30",
              )}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Link>
            <span className="text-muted-foreground">
              {page + 1} / {pages}
            </span>
            <Link
              to="/library"
              search={(prev) => ({ ...prev, page: page + 1 })}
              disabled={page + 1 >= pages}
              className={cn(
                "glass grid size-10 place-items-center rounded-full",
                page + 1 >= pages && "pointer-events-none opacity-30",
              )}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </Link>
          </nav>
        )}
      </section>
    </PageShell>
  );
}

function LibraryError() {
  const router = useRouter();
  return (
    <PageShell>
      <section className="mx-auto max-w-3xl px-5 pt-28 text-center">
        <h1 className="text-4xl font-semibold tracking-tight">The library didn't load.</h1>
        <button
          onClick={() => router.invalidate()}
          className="mt-6 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
        >
          Try again
        </button>
      </section>
    </PageShell>
  );
}

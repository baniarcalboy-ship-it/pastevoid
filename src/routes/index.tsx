import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Infinity as InfinityIcon,
  Gamepad2,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import glassArt from "@/assets/void-glass.webp";
import { Composer } from "@/components/void/composer";
import { PageShell } from "@/components/void/site-chrome";
import { fetchStats } from "@/lib/void.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PasteVoid — Paste, alias & image hosting" },
      {
        name: "description",
        content:
          "Drop text or images into the void. Raw URLs, CORS-open JSON API, Roblox-ready, kept forever.",
      },
      { property: "og:title", content: "PasteVoid — Paste, alias & image hosting" },
      {
        property: "og:description",
        content:
          "Drop text or images into the void. Raw URLs, CORS-open JSON API, Roblox-ready, kept forever.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: () => fetchStats(),
  component: Index,
});

const FEATURES = [
  {
    icon: InfinityIcon,
    title: "Kept forever",
    body: "Every edit keeps a permanent, compressed version. Identical images are deduplicated, so repeated bytes cost nothing extra.",
  },
  {
    icon: Zap,
    title: "Machine-first",
    body: "Plain JSON, open CORS, no accounts, no redirects. Latest raw text refreshes within a minute; versions stay immutable.",
  },
  {
    icon: Gamepad2,
    title: "Roblox-ready",
    body: "loadstring(game:HttpGet(rawUrl))() just works. Upload screenshots straight from HttpService.",
  },
  {
    icon: ShieldCheck,
    title: "Hardened",
    body: "Unguessable IDs, per-IP rate limits, escaped rendering, nosniff and sandboxed raw responses.",
  },
];

function Index() {
  const stats = Route.useLoaderData();
  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-5 pt-16 sm:pt-24">
        <div className="grid items-start gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div className="animate-rise">
            <p className="eyebrow flex items-center gap-2">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-primary" /> Vol. 01 —
              Paste &amp; image host
            </p>
            <h1 className="mt-6 text-[3.4rem] font-semibold leading-[0.92] tracking-[-0.045em] sm:text-7xl lg:text-[5.6rem]">
              Paste it.
              <br />
              <span className="font-display font-normal italic tracking-[-0.02em] text-lime-gradient">
                Host it.
              </span>
              <br />
              Forget it.
            </h1>
            <p className="mt-7 max-w-md text-lg leading-relaxed text-muted-foreground">
              A quiet, permanent home for code, logs and screenshots — with raw links your scripts,
              bots and game servers can fetch instantly.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/docs"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-glass-border px-5 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
              >
                Read the API <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/library"
                className="flex gap-6 rounded-xl px-2 py-1 font-mono text-xs text-subtle transition-colors hover:bg-accent"
              >
                <div>
                  <dt>pastes</dt>
                  <span className="block text-base text-foreground">
                    {stats.pastes.toLocaleString()}
                  </span>
                </div>
                <div>
                  <dt>images</dt>
                  <span className="block text-base text-foreground">
                    {stats.images.toLocaleString()}
                  </span>
                </div>
              </Link>
            </div>
          </div>

          <div className="relative animate-rise [animation-delay:120ms]">
            <img
              src={glassArt}
              alt=""
              width={1600}
              height={1008}
              className="pointer-events-none absolute -inset-x-16 -top-20 -z-10 h-[130%] w-[calc(100%+8rem)] max-w-none rounded-[3rem] object-cover opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_72%)]"
            />
            <Composer />
          </div>
        </div>
      </section>

      <section className="mt-28 border-y bg-background/40 py-5 backdrop-blur-sm">
        <div className="overflow-hidden">
          <div className="flex w-max animate-marquee gap-10 font-mono text-sm text-subtle">
            {Array.from({ length: 2 }).flatMap((_, k) =>
              [
                "POST /api/paste",
                "GET /raw/:id",
                "GET /p/:id",
                "POST /api/upload-image",
                "GET /img/:file",
                "GET /api/health",
              ].map((e) => (
                <span key={`${k}-${e}`} className="flex items-center gap-10">
                  {e}
                  <span className="text-primary">✦</span>
                </span>
              )),
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-5">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow">02 — Principles</p>
            <h2 className="mt-4 text-4xl font-semibold leading-[1] tracking-[-0.035em] sm:text-5xl">
              Small surface.{" "}
              <span className="font-display font-normal italic text-primary">Long memory.</span>
            </h2>
          </div>
          <div className="grid gap-px overflow-hidden rounded-3xl border bg-border sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, body }, i) => (
              <div key={title} className="group bg-background p-7 transition-colors hover:bg-card">
                <div className="flex items-center justify-between">
                  <Icon className="size-5 text-primary" />
                  <span className="font-mono text-xs text-subtle">0{i + 1}</span>
                </div>
                <h3 className="mt-8 text-lg font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-5">
        <div className="glass relative overflow-hidden rounded-3xl p-8 sm:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 size-80 void-orb" />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <p className="eyebrow flex items-center gap-2">
                <Layers className="size-3.5" /> One line, anywhere
              </p>
              <pre className="mt-5 overflow-x-auto font-mono text-sm leading-relaxed text-muted-foreground">
                <span className="text-subtle">-- Luau</span>
                {"\n"}
                <span className="text-primary">loadstring</span>(game:HttpGet(
                <span className="text-foreground">"…/raw/ab12Cd34Ef"</span>))()
              </pre>
            </div>
            <Link
              to="/docs"
              className="inline-flex h-12 w-fit items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground glow"
            >
              Explore the API <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

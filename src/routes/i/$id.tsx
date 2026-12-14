import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/void/copy-button";
import { ImageTools } from "@/components/void/image-tools";
import { PageShell } from "@/components/void/site-chrome";
import { fetchImage } from "@/lib/void.functions";
import { formatBytes } from "@/lib/void.shared";

export const Route = createFileRoute("/i/$id")({
  loader: ({ params }) => fetchImage({ data: { id: params.id } }),
  head: ({ loaderData }) => {
    const desc = loaderData
      ? `${loaderData.width ?? "?"}×${loaderData.height ?? "?"} ${loaderData.ext.toUpperCase()} image on PasteVoid.`
      : "Image on PasteVoid.";
    return {
      meta: [
        { title: `Image ${loaderData?.id ?? ""} — PasteVoid` },
        { name: "description", content: desc },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: `Image ${loaderData?.id ?? ""} — PasteVoid` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  notFoundComponent: Missing,
  component: ImagePage,
});

function ImagePage() {
  const img = Route.useLoaderData();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const path = `/img/${img.id}.${img.ext}`;
  const direct = `${origin}${path}`;
  const page = `${origin}/i/${img.id}`;

  const embeds = [
    { label: "Direct link", value: direct },
    { label: "Page link", value: page },
    { label: "Markdown", value: `![image](${direct})` },
    { label: "HTML", value: `<img src="${direct}" alt="" />` },
  ];

  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-5 pt-12 sm:pt-16">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Upload another
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="glass-strong relative grid min-h-[320px] place-items-center overflow-hidden rounded-3xl p-4 sm:p-6">
            <div className="pointer-events-none absolute inset-0 void-grid opacity-60" />
            <img
              src={`/img/${img.id}@${img.version}.${img.ext}`}
              alt={`Hosted image ${img.id}`}
              width={img.width ?? undefined}
              height={img.height ?? undefined}
              className="relative h-auto max-h-[72vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>

          <aside className="animate-rise">
            <p className="eyebrow">
              Image · <span className="normal-case tracking-normal text-foreground">{img.id}</span>
            </p>
            <h1 className="mt-3 text-4xl font-semibold leading-[1] tracking-[-0.035em]">
              Hosted <span className="font-display font-normal italic text-primary">forever.</span>
            </h1>
            <p className="mt-3 font-mono text-xs text-primary">v{img.version}</p>
            <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border bg-border font-mono text-xs">
              {[
                ["format", img.ext.toUpperCase()],
                ["size", formatBytes(img.size_bytes)],
                ["pixels", img.width && img.height ? `${img.width}×${img.height}` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="bg-background p-3">
                  <dt className="text-subtle">{k}</dt>
                  <dd className="mt-1 text-sm text-foreground">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 space-y-3">
              {embeds.map((e) => (
                <div key={e.label} className="glass rounded-2xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">{e.label}</span>
                    <CopyButton value={e.value} variant="ghost" size="sm" />
                  </div>
                  <code className="mt-1 block truncate font-mono text-xs text-muted-foreground">
                    {e.value || path}
                  </code>
                </div>
              ))}
            </div>
            <Button variant="lime" size="xl" className="mt-6 w-full" asChild>
              <a href={path} target="_blank" rel="noreferrer">
                <ExternalLink /> Open original
              </a>
            </Button>
            <ImageTools id={img.id} version={img.version} />
          </aside>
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
          This image doesn't exist. Check the link and try again.
        </p>
        <Button variant="lime" size="xl" className="mt-8" asChild>
          <Link to="/">
            <Plus /> Upload an image
          </Link>
        </Button>
      </section>
    </PageShell>
  );
}

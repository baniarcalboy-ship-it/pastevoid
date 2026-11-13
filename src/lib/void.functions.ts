import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { ID_RE } from "./void.shared";

// Public by design: pastes and images are addressed by unguessable IDs.
export const fetchPaste = createServerFn({ method: "GET" })
  .inputValidator((input: { id: string }) => {
    if (!ID_RE.test(input.id)) throw notFound();
    return input;
  })
  .handler(async ({ data }) => {
    const { getPaste } = await import("./void.server");
    const paste = await getPaste(data.id);
    if (!paste) throw notFound();
    return paste;
  });

export const fetchImage = createServerFn({ method: "GET" })
  .inputValidator((input: { id: string }) => {
    if (!ID_RE.test(input.id)) throw notFound();
    return input;
  })
  .handler(async ({ data }) => {
    const { getImageMeta } = await import("./void.server");
    const img = await getImageMeta(data.id);
    if (!img) throw notFound();
    return img;
  });

export const fetchStats = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { getStats } = await import("./void.server");
    return await getStats();
  } catch {
    return { pastes: 0, images: 0 };
  }
});

export const fetchLibrary = createServerFn({ method: "GET" })
  .inputValidator((input: { tab: "pastes" | "images"; page: number; q: string; lang: string }) => ({
    tab: input.tab === "images" ? ("images" as const) : ("pastes" as const),
    page: Math.max(0, Math.min(10_000, Math.floor(Number(input.page) || 0))),
    q: String(input.q ?? "")
      .slice(0, 100)
      .trim(),
    lang: String(input.lang ?? "")
      .slice(0, 32)
      .trim()
      .toLowerCase(),
  }))
  .handler(async ({ data }) => {
    const { listPastes, listImages } = await import("./void.server");
    if (data.tab === "images") {
      const r = await listImages(data.page, data.q);
      return {
        tab: "images" as const,
        pastes: [],
        images: r.items,
        total: r.total,
        pageSize: r.pageSize,
      };
    }
    const r = await listPastes(data.page, data.q, data.lang);
    return {
      tab: "pastes" as const,
      pastes: r.items,
      images: [],
      total: r.total,
      pageSize: r.pageSize,
    };
  });

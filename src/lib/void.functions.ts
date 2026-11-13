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

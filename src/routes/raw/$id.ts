import { createFileRoute } from "@tanstack/react-router";
import { json, parseVersionedPasteId, preflight, rawTextResponse } from "@/lib/void.shared";

export const Route = createFileRoute("/raw/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const parsed = parseVersionedPasteId(params.id);
        if (!parsed) return json({ error: "not found" }, 404);
        try {
          const { getPasteContent, getPasteVersionContent } = await import("@/lib/void.server");
          const content = parsed.version
            ? await getPasteVersionContent(parsed.id, parsed.version)
            : await getPasteContent(parsed.id);
          if (content === null) return json({ error: "not found" }, 404);
          return rawTextResponse(content, parsed.version !== null);
        } catch (e) {
          console.error("raw paste failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { CORS_HEADERS, ID_RE, json, preflight } from "@/lib/void.shared";

export const Route = createFileRoute("/raw/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        const { getPasteContent } = await import("@/lib/void.server");
        const content = await getPasteContent(params.id);
        if (content === null) return json({ error: "not found" }, 404);
        return new Response(content, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
          },
        });
      },
    },
  },
});

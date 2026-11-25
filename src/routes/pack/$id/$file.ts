import { createFileRoute } from "@tanstack/react-router";
import { CORS_HEADERS, ID_RE, json, PACK_FILE_RE, preflight } from "@/lib/void.shared";

export const Route = createFileRoute("/pack/$id/$file")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        if (!ID_RE.test(params.id) || !PACK_FILE_RE.test(params.file))
          return json({ error: "not found" }, 404);
        try {
          const { getPackFile } = await import("@/lib/void.server");
          const file = await getPackFile(params.id, params.file);
          if (!file) return json({ error: "not found" }, 404);
          return new Response(file.blob.stream(), {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              "Content-Type": file.mimeType,
              "Content-Length": String(file.sizeBytes),
              "Cache-Control": "public, max-age=60",
              "X-Content-Type-Options": "nosniff",
              "Content-Security-Policy": "default-src 'none'; sandbox",
            },
          });
        } catch (e) {
          console.error("pack file failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { CORS_HEADERS, EXT_TO_MIME, json, preflight } from "@/lib/void.shared";

const FILE_RE = /^([A-Za-z0-9]{6,32})\.(png|jpg|webp|gif)$/;

export const Route = createFileRoute("/img/$file")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const m = FILE_RE.exec(params.file);
        if (!m) return json({ error: "not found" }, 404);
        const { downloadImage } = await import("@/lib/void.server");
        const blob = await downloadImage(`${m[1]}.${m[2]}`);
        if (!blob) return json({ error: "not found" }, 404);
        return new Response(blob.stream(), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": EXT_TO_MIME[m[2]],
            "Content-Length": String(blob.size),
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
          },
        });
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { ID_RE, json, preflight, publicOrigin } from "@/lib/void.shared";

export const Route = createFileRoute("/pack/$id/manifest.json")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ request, params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { getPackManifest } = await import("@/lib/void.server");
          const manifest = await getPackManifest(params.id);
          if (!manifest) return json({ error: "not found" }, 404);
          const origin = publicOrigin(request);
          return json(
            {
              id: manifest.id,
              version: manifest.version,
              files: manifest.files.map((file) => ({
                file: file.file,
                url: `${origin}/pack/${manifest.id}/${encodeURIComponent(file.file)}`,
                width: file.width,
                height: file.height,
                bytes: file.bytes,
                sha256: file.sha256,
              })),
            },
            200,
            { "Cache-Control": "public, max-age=60" },
          );
        } catch (e) {
          console.error("pack manifest failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { imageResponse, json, parseVersionedImageFile, preflight } from "@/lib/void.shared";

export const Route = createFileRoute("/img/$file")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const parsed = parseVersionedImageFile(params.file);
        if (!parsed) return json({ error: "not found" }, 404);
        try {
          const { getImageFile } = await import("@/lib/void.server");
          const file = await getImageFile(parsed.id, parsed.version, parsed.ext);
          if (!file) return json({ error: "not found" }, 404);
          return imageResponse(file.blob, file.mime, parsed.version !== null);
        } catch (e) {
          console.error("image read failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

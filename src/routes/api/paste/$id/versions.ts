import { createFileRoute } from "@tanstack/react-router";
import { ID_RE, json, preflight } from "@/lib/void.shared";

export const Route = createFileRoute("/api/paste/$id/versions")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { listPasteVersions } = await import("@/lib/void.server");
          const versions = await listPasteVersions(params.id);
          if (!versions) return json({ error: "not found" }, 404);
          return json({ id: params.id, versions });
        } catch (e) {
          console.error("paste versions failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

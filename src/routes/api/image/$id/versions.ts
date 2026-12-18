import { createFileRoute } from "@tanstack/react-router";
import { ID_RE, json, preflight } from "@/lib/void.shared";

export const Route = createFileRoute("/api/image/$id/versions")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { listImageVersions } = await import("@/lib/void.server");
          const versions = await listImageVersions(params.id);
          return versions ? json({ id: params.id, versions }) : json({ error: "not found" }, 404);
        } catch (e) {
          console.error("image versions failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

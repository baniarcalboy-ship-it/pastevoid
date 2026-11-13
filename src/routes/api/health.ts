import { createFileRoute } from "@tanstack/react-router";
import { json, preflight } from "@/lib/void.shared";

// Fallback only: edge isolates are short-lived, so their own uptime is near zero.
let startedAt: number | null = null;

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async () => {
        startedAt ??= Date.now();
        let uptime: number | null = null;
        try {
          const { getDbUptime } = await import("@/lib/void.server");
          uptime = await getDbUptime();
        } catch {
          uptime = null;
        }
        const db = uptime !== null;
        return json(
          { ok: db, uptime: uptime ?? Math.floor((Date.now() - startedAt) / 1000), db },
          db ? 200 : 503,
          { "Cache-Control": "no-store" },
        );
      },
    },
  },
});

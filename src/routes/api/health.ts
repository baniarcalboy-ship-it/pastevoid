import { createFileRoute } from "@tanstack/react-router";
import { json, preflight } from "@/lib/void.shared";

// Set on first request: module-scope clocks are frozen on the edge runtime.
let startedAt: number | null = null;

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async () => {
        startedAt ??= Date.now();
        return json({ ok: true, uptime: Math.floor((Date.now() - startedAt) / 1000) }, 200, {
          "Cache-Control": "no-store",
        });
      },
    },
  },
});

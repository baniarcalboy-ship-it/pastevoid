import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  json,
  preflight,
  publicOrigin,
  validatePaste,
} from "@/lib/void.shared";

export const Route = createFileRoute("/api/paste")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      POST: async ({ request }) => {
        try {
          const { allowRequest, createPaste } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "paste", 30)))
            return json({ error: "rate limited: max 30 paste uploads per minute" }, 429, {
              "Retry-After": "60",
            });

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const input = validatePaste(body);
          const { id, editKey } = await createPaste(input);
          const origin = publicOrigin(request);
          const page = `${origin}/p/${id}`;
          return json(
            { id, editKey, rawUrl: `${origin}/raw/${id}`, url: page, pasteUrl: page, link: page },
            201,
          );
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("paste failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

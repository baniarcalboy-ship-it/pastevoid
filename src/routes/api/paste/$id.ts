import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  ID_RE,
  json,
  preflight,
  publicOrigin,
  requireEditKey,
  validatePaste,
  WRITE_RATE_LIMIT,
} from "@/lib/void.shared";

export const Route = createFileRoute("/api/paste/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      PUT: async ({ request, params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { allowRequest, updatePaste } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "paste-edit", WRITE_RATE_LIMIT)))
            return json({ error: "rate limited: max 30 paste edits per minute" }, 429, {
              "Retry-After": "60",
            });

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const editKey = requireEditKey(body);
          const { content } = validatePaste(body);
          const version = await updatePaste(params.id, content, editKey);
          if (version === -1) return json({ error: "not found" }, 404);
          if (version === 0) return json({ error: "forbidden" }, 403);
          return json({
            id: params.id,
            version,
            rawUrl: `${publicOrigin(request)}/raw/${params.id}`,
          });
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("paste edit failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  json,
  preflight,
  publicOrigin,
  requireEditKey,
  validateAliasName,
  validatePasteTarget,
  WRITE_RATE_LIMIT,
} from "@/lib/void.shared";

export const Route = createFileRoute("/api/alias/$name")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      PUT: async ({ request, params }) => {
        try {
          const { allowRequest, updateAlias } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "alias", WRITE_RATE_LIMIT)))
            return json({ error: "rate limited: max 30 alias writes per minute" }, 429, {
              "Retry-After": "60",
            });

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const editKey = requireEditKey(body);
          const name = validateAliasName(params.name);
          const target = validatePasteTarget(body);
          const result = await updateAlias(name, target, editKey);
          if (result === "not-found") return json({ error: "not found" }, 404);
          if (result === "forbidden") return json({ error: "forbidden" }, 403);
          if (result === "target-not-found") return json({ error: "target paste not found" }, 404);
          const url = `${publicOrigin(request)}/r/${name}`;
          return json({ name, target, url, rawUrl: url });
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("alias update failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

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

export const Route = createFileRoute("/api/alias")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      POST: async ({ request }) => {
        try {
          const { allowRequest, createAlias } = await import("@/lib/void.server");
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
          const name = validateAliasName(
            body && typeof body === "object" && "name" in body
              ? String((body as { name?: unknown }).name ?? "")
              : "",
          );
          const target = validatePasteTarget(body);
          const result = await createAlias(name, target, editKey);
          if (result === "forbidden") return json({ error: "forbidden" }, 403);
          if (result === "target-not-found") return json({ error: "target paste not found" }, 404);
          if (result === "conflict") return json({ error: "alias already exists" }, 409);
          const url = `${publicOrigin(request)}/r/${name}`;
          return json({ name, target, url, rawUrl: url }, 201);
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("alias creation failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

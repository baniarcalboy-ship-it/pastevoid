import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  ID_RE,
  json,
  parseImagePayload,
  preflight,
  publicOrigin,
  requireEditKey,
  WRITE_RATE_LIMIT,
} from "@/lib/void.shared";

export const Route = createFileRoute("/api/image/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      PUT: async ({ request, params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { allowRequest, updateImage } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "image-edit", WRITE_RATE_LIMIT)))
            return json({ error: "rate limited: max 30 image edits per minute" }, 429, {
              "Retry-After": "60",
            });
          if (Number(request.headers.get("content-length") ?? 0) > 15 * 1024 * 1024)
            throw new ApiError(413, "image exceeds 10 MB");
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const editKey = requireEditKey(body);
          const image = parseImagePayload(body);
          const version = await updateImage(params.id, image, editKey);
          if (version === -1) return json({ error: "not found" }, 404);
          if (version === 0) return json({ error: "forbidden" }, 403);
          return json({
            id: params.id,
            version,
            directUrl: `${publicOrigin(request)}/img/${params.id}.${image.ext}`,
          });
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("image edit failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  ID_RE,
  json,
  MAX_PACK_IMAGE_BYTES,
  MAX_PACK_IMAGES,
  parsePackImages,
  preflight,
  publicOrigin,
  requireEditKey,
  WRITE_RATE_LIMIT,
} from "@/lib/void.shared";

const MAX_BODY_BYTES = Math.ceil((MAX_PACK_IMAGE_BYTES * MAX_PACK_IMAGES * 4) / 3) + 1024 * 1024;

export const Route = createFileRoute("/api/pack/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      PUT: async ({ request, params }) => {
        if (!ID_RE.test(params.id)) return json({ error: "not found" }, 404);
        try {
          const { allowRequest, updatePack } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "pack", WRITE_RATE_LIMIT)))
            return json({ error: "rate limited: max 30 pack writes per minute" }, 429, {
              "Retry-After": "60",
            });
          const len = Number(request.headers.get("content-length") ?? 0);
          if (len > MAX_BODY_BYTES) throw new ApiError(413, "pack request is too large");

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const editKey = requireEditKey(body);
          const images = parsePackImages(body);
          const version = await updatePack(params.id, images, editKey);
          if (version === -1) return json({ error: "not found" }, 404);
          if (version === 0) return json({ error: "forbidden" }, 403);
          return json({
            id: params.id,
            version,
            manifestUrl: `${publicOrigin(request)}/pack/${params.id}/manifest.json`,
          });
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("pack update failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  json,
  MAX_PACK_IMAGE_BYTES,
  MAX_PACK_IMAGES,
  parsePackImages,
  preflight,
  publicOrigin,
  validatePackName,
  WRITE_RATE_LIMIT,
} from "@/lib/void.shared";

const MAX_BODY_BYTES = Math.ceil((MAX_PACK_IMAGE_BYTES * MAX_PACK_IMAGES * 4) / 3) + 1024 * 1024;

export const Route = createFileRoute("/api/pack")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      POST: async ({ request }) => {
        try {
          const { allowRequest, createPack } = await import("@/lib/void.server");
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
          const name = validatePackName(body);
          const images = parsePackImages(body);
          const { id, editKey } = await createPack(name, images);
          return json(
            { id, editKey, manifestUrl: `${publicOrigin(request)}/pack/${id}/manifest.json` },
            201,
          );
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("pack creation failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

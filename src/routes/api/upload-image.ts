import { createFileRoute } from "@tanstack/react-router";
import {
  ApiError,
  clientIp,
  json,
  parseImagePayload,
  preflight,
  publicOrigin,
} from "@/lib/void.shared";

export const Route = createFileRoute("/api/upload-image")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      POST: async ({ request }) => {
        try {
          const { allowRequest, createEditableImage } = await import("@/lib/void.server");
          if (!(await allowRequest(clientIp(request), "image", 30)))
            return json({ error: "rate limited: max 30 image uploads per minute" }, 429, {
              "Retry-After": "60",
            });

          const len = Number(request.headers.get("content-length") ?? 0);
          if (len > 15 * 1024 * 1024) throw new ApiError(413, "image exceeds 10 MB");

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new ApiError(400, "body must be valid JSON");
          }
          const img = parseImagePayload(body);
          const { id, ext, editKey } = await createEditableImage(img);
          const direct = `${publicOrigin(request)}/img/${id}.${ext}`;
          return json(
            {
              id,
              editKey,
              directUrl: direct,
              imageUrl: direct,
              url: direct,
              rawUrl: direct,
              pageUrl: `${publicOrigin(request)}/i/${id}`,
            },
            201,
          );
        } catch (e) {
          if (e instanceof ApiError) return json({ error: e.message }, e.status);
          console.error("image upload failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

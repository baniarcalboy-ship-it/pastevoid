import { createFileRoute } from "@tanstack/react-router";
import { ALIAS_NAME_RE, json, preflight, rawTextResponse } from "@/lib/void.shared";

export const Route = createFileRoute("/r/$name")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        if (!ALIAS_NAME_RE.test(params.name)) return json({ error: "not found" }, 404);
        try {
          const { getAliasContent } = await import("@/lib/void.server");
          const content = await getAliasContent(params.name);
          if (content === null) return json({ error: "not found" }, 404);
          return rawTextResponse(content);
        } catch (e) {
          console.error("alias read failed", e);
          return json({ error: "internal error" }, 500);
        }
      },
    },
  },
});

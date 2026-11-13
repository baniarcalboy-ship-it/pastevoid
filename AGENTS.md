<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## PasteVoid architecture
- Public API endpoints live as TanStack server routes at their contract paths (`/api/paste`, `/api/upload-image`, `/api/health`, `/raw/$id`, `/img/$file`) — machine clients need exact URLs, so they are not under `/api/public/`; the site must stay publicly visible.
- Validation/parsing is pure in `src/lib/void.shared.ts` (unit-tested); DB/storage access is in `src/lib/void.server.ts`, always loaded via dynamic `import()` inside handlers so the service-role client never reaches the browser.
- Tables have RLS on with no anon/authenticated policies; only server code (service role) reads/writes. Images live in a private bucket and are proxied through `/img/*` so URLs stay on our host.
- Pastes and images are deduplicated by SHA-256 to minimise storage; paste text column uses lz4 compression.
- Rate limiting uses the `hit_rate_limit` SQL function (fails open), with separate buckets per upload type, because edge workers are stateless.
- `/api/health` uptime comes from the database process start time (`void_uptime`), since edge isolates are short-lived.
- Library listings read the stored `preview`/`line_count` columns, never full paste content, so list queries stay small.

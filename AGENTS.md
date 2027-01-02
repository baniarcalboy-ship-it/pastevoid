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

- Public API endpoints live as TanStack server routes at their contract paths (`/api/paste`, `/api/alias`, `/api/pack`, `/api/upload-image`, `/api/health`, `/raw/$id`, `/r/$name`, `/pack/$id/*`, `/img/$file`) — machine clients need exact URLs, so they are not under `/api/public/`; the site must stay publicly visible.
- Validation/parsing is pure in `src/lib/void.shared.ts` (unit-tested); DB/storage access is in `src/lib/void.server.ts`, always loaded via dynamic `import()` inside handlers so the service-role client never reaches the browser.
- Tables have RLS on with no anon/authenticated policies; only server code (service role) reads/writes. Image bytes live in private Cloudflare R2 and are proxied through `/img/*` and `/pack/*` so URLs stay on our host; legacy object storage is only a read fallback during migration.
- R2 access goes through the linked Cloudflare connector gateway in `src/lib/cloudflare-r2.server.ts`; credentials and account ID are server-only, object bodies are raw bytes, and the database keeps the same `storage_path` keys.
- `scripts/migrate-images-to-r2.ts` pages permanent image versions, copies each unique object once and verifies SHA-256; `--delete-legacy` runs only after the full copy so migration cannot change URLs or lose unverified bytes.
- Images are deduplicated by SHA-256 and shared by packs to minimise storage; current paste text and every version use lz4 compression. Pastes have separate identities even when content matches so public content cannot be used to claim edit rights.
- Paste, image, and pack edit secrets are returned once and stored only as SHA-256 hashes; service-role-only RPCs check keys and increment versions atomically to protect ownership under concurrent edits.
- Editable image identities reference deduplicated immutable storage objects and permanent image_versions; pack images remain non-editable identities so standalone edits never change pack files. Latest image links resolve metadata (even after format changes), while numbered image links are immutable.
- Rate limiting uses the `hit_rate_limit` SQL function (fails open), with separate buckets per write type, because edge workers are stateless; reads are unlimited. Latest paste/alias/pack responses cache for 60 seconds, while numbered paste versions are immutable.
- `/api/health` uptime comes from the database process start time (`void_uptime`), since edge isolates are short-lived.
- Library listings read the stored `preview`/`line_count` columns, never full paste content, so list queries stay small.
- Cloudflare paste preparation uses `cloudflare-d1.server.ts` for parameterized gateway queries and `cloudflare-pastes.server.ts` for SHA-256-addressed gzip objects in private R2; D1 stores metadata and atomically records versions with triggers. Do not activate it before the confirmed D1 schema and access are verified, so existing clients never switch to an unprovisioned store.

- GitHub storage runs on the isolated `storage` branch of the confirmed repository, never the synced code branch; `github-storage.server.ts` uses gateway credentials, encrypted proofs and paste bytes, and non-forced atomic Git tree/commit/ref updates to preserve versions under concurrent writes. Activate through `GITHUB_STORAGE_ACTIVE` only after verified migration; images are SHA-256-addressed raw blobs and catalog pages contain at most 24 public summaries.

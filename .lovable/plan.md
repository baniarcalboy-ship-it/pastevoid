# PasteVoid: editable pastes, aliases, and image packs

## What changes

- Add secret-key editing for pastes, numbered immutable versions, latest raw URLs with 60-second caching, and a public version-history endpoint.
- Add first-come named aliases whose `/r/:name` URL always serves the latest target paste without redirects.
- Add image packs of 1–40 images, 2 MB each, with stable filenames, exact-byte responses, JSON manifests, and secret-key updates that increment the pack version.
- Return a one-time edit key from paste and pack creation. Store only key hashes, never the secrets themselves.
- Update `/docs` with request/response details and curl examples for every new endpoint; refresh outdated “immutable paste” copy.
- Preserve every existing endpoint, response field, page, and URL. Keep public reads free of cookies, authentication, redirects, and rate limits.

## Technical approach

- Add version, alias, and pack tables with service-only access; reuse the existing deduplicated image storage for pack files.
- Store compressed paste snapshots and use a database operation that checks the edit key and increments versions atomically.
- Add pure payload validators and focused tests for the stated limits, filenames, aliases, status codes, and cache rules.
- Add the new TanStack server routes at their exact contract paths, with JSON errors, CORS, and 30 writes/minute/IP limits.
- Exercise create → edit → latest/versioned reads, alias creation/re-pointing, and pack creation/update/manifest/file downloads before publishing.

## Storage note

Identical images remain deduplicated. Paste versions are compressed; separate paste identities keep edit keys private instead of letting someone reclaim a paste by re-uploading known content.

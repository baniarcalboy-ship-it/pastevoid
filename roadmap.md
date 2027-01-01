# Current work

- [x] Link Cloudflare and build a tested byte-exact R2 image storage adapter with legacy read fallback.
- [x] Add Workers R2 Storage access to the Cloudflare token and verify account access.
- [x] Create the confirmed private `pastevoid` R2 bucket and test exact-byte upload/download.
- [x] Configure the Cloudflare account ID.
- [x] Prepare a resumable SHA-256-verified legacy migration script.
- [x] Finish image editing code, docs, focused tests, formatting, and TypeScript verification.
- [ ] Copy every unique legacy image object to R2 and verify its SHA-256 — waits for the hosted database to finish starting.
- [ ] Verify existing image and pack URLs, then remove verified legacy copies.
- [ ] Finish hosted database recovery and verify paste creation — Cloud credits refreshed January 1 and wake-up succeeded; hosted database is still starting after three status checks.
- [ ] Verify image secret-key editing and permanent image version history end to end — waits for the hosted database to finish starting.

- [x] Add versioned, secret-key paste editing and raw-version reads.
- [x] Add named aliases with stable raw links and secret-key re-pointing.
- [x] Add versioned image packs with exact-byte file serving and manifests.
- [x] Update API docs and stale immutable-paste copy.
- [x] Add focused tests and verify all new flows end to end.
- [x] Commit the completed changes.

## Cloudflare pastes
- [x] Confirm permission to create a Cloudflare D1 database named `pastevoid`.
- [ ] Enable D1 access on the Cloudflare token — blocked: R2 works, D1 returns authentication error after reconnect.
- [x] Prepare and test D1 metadata and deduplicated compressed R2 paste-byte storage — 34 tests pass, targeted lint and build checks pass; adapter remains inactive.
- [ ] Create D1 tables and connect every paste/alias/library path after D1 access is granted.
- [ ] Copy legacy paste versions and keys without changing URLs — waits for the source database to finish starting.
- [ ] Verify paste creation, editing, versions, aliases, and library in the running app — waits on D1 permission and provisioning.

## GitHub storage (replaces pending Cloudflare paste migration)
- [x] Confirm public repository visibility and the `paste/pastes` and `paste/images` layout.
- [x] Connect GitHub.
- [x] Confirm destination: existing public `baniarcalboy-ship-it/pastevoid`, separate `storage` branch.
- [ ] Implement GitHub content storage, preserving existing links, editing, versions, aliases, packs, and library.
- [ ] Copy and verify existing content without deleting the source.
- [ ] Verify creation and reads in the running app before activating and publishing.
- [ ] Include all existing paste/image versions, aliases, and packs; remove runtime dependence on Lovable Cloud only after verification.

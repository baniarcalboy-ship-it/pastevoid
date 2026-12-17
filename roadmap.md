# Current work

- [x] Link Cloudflare and build a tested byte-exact R2 image storage adapter with legacy read fallback.
- [ ] Add Workers R2 Storage Read/Edit access to the Cloudflare token — provider rejected the current token's R2 access.
- [ ] Create the confirmed private `pastevoid` R2 bucket after token access is updated.
- [ ] Configure the Cloudflare account ID.
- [ ] Copy every unique legacy image object to R2 and verify its SHA-256 — blocked by the paused hosted database.
- [ ] Verify existing image and pack URLs, then remove verified legacy copies.
- [ ] Restore database availability — blocked by exhausted Cloud credits; free allowance refreshes January 1.
- [ ] Verify image secret-key editing and permanent image version history end to end — blocked by the paused hosted database.

- [x] Add versioned, secret-key paste editing and raw-version reads.
- [x] Add named aliases with stable raw links and secret-key re-pointing.
- [x] Add versioned image packs with exact-byte file serving and manifests.
- [x] Update API docs and stale immutable-paste copy.
- [x] Add focused tests and verify all new flows end to end.
- [x] Commit the completed changes.

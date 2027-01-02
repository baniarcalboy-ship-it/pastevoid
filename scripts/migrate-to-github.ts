// Resumable copy. Source rows and objects are never deleted or modified.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { downloadImage } from "@/lib/void.server";
import { sha256Hex } from "@/lib/void.shared";
import {
  transaction,
  readRecord,
  readBytes,
  jsonChange,
  binaryChange,
  seal,
  unseal,
  type FileChange,
} from "@/lib/github-storage.server";
import {
  recordPath,
  indexPath,
  catalogPath,
  getCatalog,
  protectHash,
  type PasteRecord,
  type ImageRecord,
  type Version,
  type Catalog,
} from "@/lib/github-void.server";
import { gzipSync, gunzipSync } from "node:zlib";

async function counts() {
  const names = [
    "pastes",
    "paste_versions",
    "images",
    "image_versions",
    "packs",
    "aliases",
  ] as const;
  const result: Record<string, number> = {};
  for (const name of names) {
    const r = await supabaseAdmin.from(name).select("*", { count: "exact", head: true });
    if (r.error) throw new Error(r.error.message);
    result[name] = r.count ?? 0;
  }
  return result;
}
async function storeText(content: string) {
  const hash = await sha256Hex(content);
  const path = `paste/pastes/bytes/${hash.slice(0, 2)}/${hash}.gz.enc`;
  const existing = await readBytes(path);
  const encoded = existing
    ? new TextDecoder().decode(existing)
    : await seal(gzipSync(new TextEncoder().encode(content)), `text:${hash}`);
  const decoded = new TextDecoder().decode(gunzipSync(await unseal(encoded, `text:${hash}`)));
  if (decoded !== content) throw new Error("Paste encryption verification failed");
  return { path, hash, file: { path, content: encoded } };
}
async function verifyText(v: Version) {
  const bytes = await readBytes(v.path);
  if (!bytes) throw new Error("Copied paste missing");
  const content = gunzipSync(await unseal(new TextDecoder().decode(bytes), `text:${v.sha256}`));
  if ((await sha256Hex(new Uint8Array(content))) !== v.sha256)
    throw new Error("Copied paste hash mismatch");
}
async function main() {
  if (process.env["GITHUB_STORAGE_ACTIVE"] === "1")
    throw new Error("Run migration before activation");
  const start = await counts();
  console.log("Source counts", JSON.stringify(start));
  let offset = 0;
  while (true) {
    const r = await supabaseAdmin
      .from("pastes")
      .select("*")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + 23);
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) break;
    const files: FileChange[] = [];
    const records: PasteRecord[] = [];
    for (const p of r.data) {
      const versions: Version[] = [];
      let vOffset = 0;
      while (true) {
        const vr = await supabaseAdmin
          .from("paste_versions")
          .select("*")
          .eq("paste_id", p.id)
          .order("version")
          .range(vOffset, vOffset + 99);
        if (vr.error) throw new Error(vr.error.message);
        if (!vr.data?.length) break;
        for (const v of vr.data) {
          const s = await storeText(v.content);
          files.push(s.file);
          versions.push({
            version: v.version,
            createdAt: v.created_at,
            size: v.size_bytes,
            path: s.path,
            sha256: s.hash,
          });
        }
        vOffset += vr.data.length;
      }
      if (!versions.some((v) => v.version === p.version)) {
        const s = await storeText(p.content);
        files.push(s.file);
        versions.push({
          version: p.version,
          createdAt: p.created_at,
          size: p.size_bytes,
          path: s.path,
          sha256: s.hash,
        });
      }
      versions.sort((a, b) => a.version - b.version);
      const latest = versions.at(-1);
      if (!latest || latest.sha256 !== (await sha256Hex(p.content)))
        throw new Error("Source changed during migration");
      const record: PasteRecord = {
        id: p.id,
        title: p.title,
        language: p.language,
        size_bytes: p.size_bytes,
        preview: p.preview,
        line_count: p.line_count,
        created_at: p.created_at,
        version: p.version,
        proof: p.edit_key_hash ? await protectHash(p.edit_key_hash, p.id) : "",
        indexPage: Math.floor(offset / 24),
        versions,
      };
      records.push(record);
      files.push(jsonChange(recordPath("pastes", p.id), record));
    }
    const summaries = records.map(
      ({ id, title, language, size_bytes, preview, line_count, created_at }) => ({
        id,
        title,
        language,
        size_bytes,
        preview,
        line_count,
        created_at,
      }),
    );
    await transaction(async (state) => {
      const c = await getCatalog(state.ref);
      c.pastes = Math.max(c.pastes, offset + records.length);
      c.ready = false;
      return {
        files: [
          ...new Map(files.map((f) => [f.path, f])).values(),
          jsonChange(indexPath("pastes", Math.floor(offset / 24)), summaries),
          jsonChange(catalogPath, c),
        ],
        value: true,
      };
    }, "Migrate verified permanent paste versions");
    for (const p of records) {
      const saved = await readRecord<PasteRecord>(recordPath("pastes", p.id));
      if (JSON.stringify(saved) !== JSON.stringify(p))
        throw new Error("Copied paste metadata mismatch");
      for (const v of p.versions) await verifyText(v);
    }
    offset += records.length;
    console.log(`Verified ${offset} pastes`);
  }
  offset = 0;
  const verifiedObjects = new Set<string>();
  while (true) {
    const r = await supabaseAdmin
      .from("images")
      .select("*")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + 23);
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) break;
    const files: FileChange[] = [];
    const records: ImageRecord[] = [];
    for (const p of r.data) {
      const vr = await supabaseAdmin
        .from("image_versions")
        .select("*")
        .eq("image_id", p.id)
        .order("version");
      if (vr.error) throw new Error(vr.error.message);
      const rows = [...(vr.data ?? [])];
      if (!rows.some((v) => v.version === p.version)) rows.push({ ...p, image_id: p.id });
      rows.sort((a, b) => a.version - b.version);
      const versions: Version[] = [];
      for (const v of rows) {
        const path = `paste/images/bytes/${v.content_hash.slice(0, 2)}/${v.content_hash}.${v.ext}`;
        if (!verifiedObjects.has(path)) {
          const existing = await readBytes(path);
          if (existing) {
            if ((await sha256Hex(existing)) !== v.content_hash)
              throw new Error("Existing GitHub image hash mismatch");
          } else {
            const blob = await downloadImage(v.storage_path);
            if (!blob) throw new Error(`Source image unavailable: ${v.image_id}`);
            const bytes = new Uint8Array(await blob.arrayBuffer());
            if ((await sha256Hex(bytes)) !== v.content_hash)
              throw new Error("Source image hash mismatch");
            files.push(await binaryChange(path, bytes));
          }
          verifiedObjects.add(path);
        }
        versions.push({
          version: v.version,
          createdAt: v.created_at,
          size: v.size_bytes,
          path,
          sha256: v.content_hash,
          ext: v.ext,
          mime: v.mime_type,
          width: v.width,
          height: v.height,
        });
      }
      const record: ImageRecord = {
        id: p.id,
        ext: p.ext,
        mime_type: p.mime_type,
        size_bytes: p.size_bytes,
        width: p.width,
        height: p.height,
        created_at: p.created_at,
        version: p.version,
        proof: p.edit_key_hash ? await protectHash(p.edit_key_hash, p.id) : "",
        indexPage: Math.floor(offset / 24),
        versions,
      };
      records.push(record);
      files.push(jsonChange(recordPath("images", p.id), record));
    }
    const summaries = records.map(
      ({ id, ext, mime_type, size_bytes, width, height, created_at }) => ({
        id,
        ext,
        mime_type,
        size_bytes,
        width,
        height,
        created_at,
      }),
    );
    await transaction(async (state) => {
      const c = await getCatalog(state.ref);
      c.images = Math.max(c.images, offset + records.length);
      return {
        files: [
          ...files,
          jsonChange(indexPath("images", Math.floor(offset / 24)), summaries),
          jsonChange(catalogPath, c),
        ],
        value: true,
      };
    }, "Migrate verified byte-exact images");
    for (const p of records) {
      const saved = await readRecord<ImageRecord>(recordPath("images", p.id));
      if (JSON.stringify(saved) !== JSON.stringify(p))
        throw new Error("Copied image metadata mismatch");
      for (const v of p.versions) {
        const bytes = await readBytes(v.path);
        if (!bytes || (await sha256Hex(bytes)) !== v.sha256)
          throw new Error("Copied image checksum mismatch");
      }
    }
    offset += records.length;
    console.log(`Verified ${offset} images`);
  }
  const extras: FileChange[] = [];
  const ar = await supabaseAdmin.from("aliases").select("*");
  if (ar.error) throw new Error(ar.error.message);
  for (const a of ar.data ?? [])
    extras.push(
      jsonChange(`paste/pastes/aliases/${a.name}.json`, {
        target: a.target,
        proof: await protectHash(a.edit_key_hash, `alias:${a.name}`),
      }),
    );
  const pr = await supabaseAdmin.from("packs").select("*");
  if (pr.error) throw new Error(pr.error.message);
  for (const p of pr.data ?? []) {
    const items = await supabaseAdmin
      .from("pack_items")
      .select("file,image_id")
      .eq("pack_id", p.id);
    if (items.error) throw new Error(items.error.message);
    extras.push(
      jsonChange(`paste/images/packs/${p.id}.json`, {
        id: p.id,
        name: p.name,
        version: p.version,
        proof: await protectHash(p.edit_key_hash, `pack:${p.id}`),
        versions: [{ version: p.version, files: items.data ?? [] }],
      }),
    );
  }
  const end = await counts();
  if (JSON.stringify(start) !== JSON.stringify(end))
    throw new Error("Source changed; rerun migration before activation");
  await transaction(async (state) => {
    const c = await getCatalog(state.ref);
    if (c.pastes !== start["pastes"] || c.images !== start["images"])
      throw new Error("Migration count mismatch");
    return { files: [...extras, jsonChange(catalogPath, { ...c, ready: true })], value: true };
  }, "Complete verified PasteVoid data migration");
  for (const file of extras) {
    const actual = await readRecord(file.path);
    if (JSON.stringify(actual) !== file.content) throw new Error("Copied alias or pack mismatch");
  }
  console.log("Migration verified", JSON.stringify(end));
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});

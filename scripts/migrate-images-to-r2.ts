// One-off legacy image migration. Run with: bun run migrate:r2
// After a successful full copy, add --delete-legacy to remove the old objects.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { downloadR2Object, r2Configured, uploadR2Object } from "@/lib/cloudflare-r2.server";
import { IMAGE_BUCKET, sha256Hex } from "@/lib/void.shared";

const PAGE_SIZE = 100;
const deleteLegacy = process.argv.includes("--delete-legacy");

interface VersionRow {
  image_id: string;
  version: number;
  storage_path: string;
  content_hash: string;
  size_bytes: number;
}

async function nextPage(afterId: string, afterVersion: number): Promise<VersionRow[]> {
  let query = supabaseAdmin
    .from("image_versions")
    .select("image_id, version, storage_path, content_hash, size_bytes")
    .order("image_id", { ascending: true })
    .order("version", { ascending: true })
    .limit(PAGE_SIZE);
  if (afterId) {
    query = query.or(
      `image_id.gt.${afterId},and(image_id.eq.${afterId},version.gt.${afterVersion})`,
    );
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function objectHash(blob: Blob): Promise<string> {
  return sha256Hex(new Uint8Array(await blob.arrayBuffer()));
}

async function copyAndVerify(path: string, expectedHash: string): Promise<"copied" | "existing"> {
  const existing = await downloadR2Object(path);
  if (existing) {
    if ((await objectHash(existing)) !== expectedHash) {
      throw new Error(`R2 hash mismatch for ${path}; refusing to overwrite it`);
    }
    return "existing";
  }

  const { data: legacy, error } = await supabaseAdmin.storage.from(IMAGE_BUCKET).download(path);
  if (error || !legacy) throw new Error(`Legacy object ${path}: ${error?.message || "not found"}`);
  if ((await objectHash(legacy)) !== expectedHash) {
    throw new Error(`Legacy hash mismatch for ${path}; refusing to copy it`);
  }

  await uploadR2Object(path, legacy);
  const copied = await downloadR2Object(path);
  if (!copied || copied.size !== legacy.size || (await objectHash(copied)) !== expectedHash) {
    throw new Error(`R2 verification failed for ${path}`);
  }
  return "copied";
}

async function main() {
  if (!r2Configured()) throw new Error("Cloudflare R2 is not configured");

  const unique = new Map<string, string>();
  let afterId = "";
  let afterVersion = 0;
  let copied = 0;
  let existing = 0;
  let rows = 0;

  while (true) {
    const page = await nextPage(afterId, afterVersion);
    if (page.length === 0) break;
    for (const row of page) {
      rows++;
      afterId = row.image_id;
      afterVersion = row.version;
      const previousHash = unique.get(row.storage_path);
      if (previousHash) {
        if (previousHash !== row.content_hash) {
          throw new Error(`Conflicting hashes for shared path ${row.storage_path}`);
        }
        continue;
      }

      const result = await copyAndVerify(row.storage_path, row.content_hash);
      unique.set(row.storage_path, row.content_hash);
      if (result === "copied") copied++;
      else existing++;
      if (unique.size % 25 === 0) {
        console.log(
          `Verified ${unique.size} unique objects (${copied} copied, ${existing} existing)`,
        );
      }
    }
  }

  if (deleteLegacy) {
    for (const path of unique.keys()) {
      const { error } = await supabaseAdmin.storage.from(IMAGE_BUCKET).remove([path]);
      if (error) throw new Error(`Could not remove legacy ${path}: ${error.message}`);
    }
  }

  console.log(
    JSON.stringify({
      versionRows: rows,
      uniqueObjects: unique.size,
      copied,
      existing,
      legacyDeleted: deleteLegacy ? unique.size : 0,
    }),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

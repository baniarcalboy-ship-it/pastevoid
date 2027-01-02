// Server-only data access for PasteVoid. Import dynamically from route handlers.
import { githubStorageActive } from "./github-storage.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { downloadR2Object, r2Configured, uploadR2Object } from "./cloudflare-r2.server";
import {
  IMAGE_BUCKET,
  newEditKey,
  newId,
  sha256Hex,
  type PackImageInput,
  type ParsedImage,
  type PasteInput,
} from "./void.shared";

/** Returns true when the caller is within the limit. Fails open if the limiter is unreachable. */
export async function allowRequest(ip: string, bucket: string, max: number, windowSeconds = 60) {
  if (githubStorageActive())
    return (await import("./github-void.server")).allowRequest(ip, bucket, max, windowSeconds);
  const { data, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    _ip: ip,
    _bucket: bucket,
    _max: max,
    _window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit error", error.message);
    return true;
  }
  return data !== false;
}

export async function createPaste(input: PasteInput): Promise<{ id: string; editKey: string }> {
  if (githubStorageActive()) return (await import("./github-void.server")).createPaste(input);
  const contentHash = await sha256Hex(input.content);
  const editKey = newEditKey();
  const editKeyHash = await sha256Hex(editKey);
  const size = new TextEncoder().encode(input.content).length;

  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const { error } = await supabaseAdmin.rpc("create_paste", {
      _id: id,
      _content: input.content,
      _title: input.title ?? "",
      _language: input.language ?? "",
      _content_hash: contentHash,
      _edit_key_hash: editKeyHash,
      _size_bytes: size,
      _preview: input.content.slice(0, 400),
      _line_count: input.content.split("\n").length,
    });
    if (!error) return { id, editKey };
    if (error.code === "23505") continue; // id collision, retry
    throw new Error(error.message);
  }
  throw new Error("could not allocate id");
}

/** -1 = missing, 0 = forbidden, positive = new version. */
export async function updatePaste(id: string, content: string, editKey: string): Promise<number> {
  if (githubStorageActive())
    return (await import("./github-void.server")).updatePaste(id, content, editKey);
  const [contentHash, editKeyHash] = await Promise.all([sha256Hex(content), sha256Hex(editKey)]);
  const { data, error } = await supabaseAdmin.rpc("update_paste", {
    _id: id,
    _content: content,
    _content_hash: contentHash,
    _edit_key_hash: editKeyHash,
    _size_bytes: new TextEncoder().encode(content).length,
    _preview: content.slice(0, 400),
    _line_count: content.split("\n").length,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function getPasteContent(id: string): Promise<string | null> {
  if (githubStorageActive()) return (await import("./github-void.server")).getPasteContent(id);
  const { data } = await supabaseAdmin.from("pastes").select("content").eq("id", id).maybeSingle();
  return data?.content ?? null;
}

export async function getPasteVersionContent(id: string, version: number): Promise<string | null> {
  if (githubStorageActive())
    return (await import("./github-void.server")).getPasteVersionContent(id, version);
  const { data } = await supabaseAdmin
    .from("paste_versions")
    .select("content")
    .eq("paste_id", id)
    .eq("version", version)
    .maybeSingle();
  return data?.content ?? null;
}

export async function listPasteVersions(id: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).listPasteVersions(id);
  const paste = await supabaseAdmin.from("pastes").select("id").eq("id", id).maybeSingle();
  if (paste.error) throw new Error(paste.error.message);
  if (!paste.data) return null;
  const { data, error } = await supabaseAdmin
    .from("paste_versions")
    .select("version, size_bytes, created_at")
    .eq("paste_id", id)
    .order("version", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => ({
    version: v.version,
    createdAt: v.created_at,
    size: v.size_bytes,
  }));
}

export async function getPaste(id: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).getPaste(id);
  const { data } = await supabaseAdmin
    .from("pastes")
    .select("id, title, language, content, size_bytes, created_at, version")
    .eq("id", id)
    .maybeSingle();
  return data;
}

/** Pack-only identities cannot be edited; their bytes still share immutable storage. */
export async function createImage(img: ParsedImage): Promise<{ id: string; ext: string }> {
  if (githubStorageActive()) return (await import("./github-void.server")).createImage(img);
  const hash = await sha256Hex(img.bytes);
  const existing = await supabaseAdmin
    .from("images")
    .select("id, ext")
    .eq("content_hash", hash)
    .eq("edit_key_hash", "")
    .limit(1)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data;
  const path = await storeImageBytes(img, hash);
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const { error } = await supabaseAdmin.rpc(
      "create_image",
      imageRpcArgs(img, hash, path, id, ""),
    );
    if (!error) return { id, ext: img.ext };
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("could not allocate image id");
}

export async function getImageMeta(id: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).getImageMeta(id);
  const { data } = await supabaseAdmin
    .from("images")
    .select("id, ext, mime_type, size_bytes, width, height, created_at, version")
    .eq("id", id)
    .maybeSingle();
  return data;
}

// Bytes are shared; public identities and edit capabilities are never shared.
async function storeImageBytes(img: ParsedImage, hash: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("image_versions")
    .select("storage_path")
    .eq("content_hash", hash)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data.storage_path;
  const legacy = await supabaseAdmin
    .from("images")
    .select("storage_path")
    .eq("content_hash", hash)
    .limit(1)
    .maybeSingle();
  if (legacy.error) throw new Error(legacy.error.message);
  if (legacy.data) return legacy.data.storage_path;
  const path = `sha256/${hash}.${img.ext}`;
  if (r2Configured()) {
    // Concurrent identical uploads safely write the same immutable bytes to one key.
    await uploadR2Object(path, new Blob([img.bytes as BufferSource], { type: img.mime }));
    return path;
  }

  // Safe rollout fallback until the R2 account is configured.
  const { error: uploadError } = await supabaseAdmin.storage
    .from(IMAGE_BUCKET)
    .upload(path, img.bytes, {
      contentType: img.mime,
      cacheControl: "31536000",
      upsert: false,
    });
  if (
    uploadError &&
    uploadError.statusCode !== "409" &&
    uploadError.message !== "The resource already exists"
  )
    throw new Error(uploadError.message);
  return path;
}

function imageRpcArgs(img: ParsedImage, hash: string, path: string, id: string, keyHash: string) {
  return {
    _id: id,
    _ext: img.ext,
    _mime_type: img.mime,
    _storage_path: path,
    _content_hash: hash,
    _edit_key_hash: keyHash,
    _size_bytes: img.bytes.length,
    _width: img.width ?? 0,
    _height: img.height ?? 0,
  };
}

export async function createEditableImage(img: ParsedImage) {
  if (githubStorageActive()) return (await import("./github-void.server")).createEditableImage(img);
  const editKey = newEditKey();
  const [hash, keyHash] = await Promise.all([sha256Hex(img.bytes), sha256Hex(editKey)]);
  const path = await storeImageBytes(img, hash);
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const { error } = await supabaseAdmin.rpc(
      "create_image",
      imageRpcArgs(img, hash, path, id, keyHash),
    );
    if (!error) return { id, ext: img.ext, editKey };
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("could not allocate image id");
}

/** Verify ownership before storing bytes; RPC repeats the check atomically. */
export async function updateImage(id: string, img: ParsedImage, editKey: string) {
  if (githubStorageActive())
    return (await import("./github-void.server")).updateImage(id, img, editKey);
  const keyHash = await sha256Hex(editKey);
  const { data, error } = await supabaseAdmin
    .from("images")
    .select("edit_key_hash")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return -1;
  if (!data.edit_key_hash || data.edit_key_hash !== keyHash) return 0;
  const hash = await sha256Hex(img.bytes);
  const path = await storeImageBytes(img, hash);
  const result = await supabaseAdmin.rpc(
    "update_image",
    imageRpcArgs(img, hash, path, id, keyHash),
  );
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function listImageVersions(id: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).listImageVersions(id);
  const image = await getImageMeta(id);
  if (!image) return null;
  const { data, error } = await supabaseAdmin
    .from("image_versions")
    .select("version, created_at, size_bytes, ext, width, height")
    .eq("image_id", id)
    .order("version", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => ({
    version: v.version,
    createdAt: v.created_at,
    size: v.size_bytes,
    ext: v.ext,
    width: v.width || null,
    height: v.height || null,
  }));
}

export async function getImageFile(id: string, version: number | null, ext: string) {
  if (githubStorageActive())
    return (await import("./github-void.server")).getImageFile(id, version, ext);
  const query =
    version === null
      ? supabaseAdmin.from("images").select("storage_path, mime_type, ext").eq("id", id)
      : supabaseAdmin
          .from("image_versions")
          .select("storage_path, mime_type, ext")
          .eq("image_id", id)
          .eq("version", version);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || (version !== null && data.ext !== ext)) return null;
  const blob = await downloadImage(data.storage_path);
  return blob ? { blob, mime: data.mime_type } : null;
}

export async function downloadImage(path: string): Promise<Blob | null> {
  if (githubStorageActive()) return (await import("./github-void.server")).downloadImage(path);
  if (r2Configured()) {
    const stored = await downloadR2Object(path);
    if (stored) return stored;
    // Existing URLs keep working while legacy objects are copied in batches.
  }
  const { data, error } = await supabaseAdmin.storage.from(IMAGE_BUCKET).download(path);
  if (error || !data) return null;
  return data;
}

export async function getStats(): Promise<{ pastes: number; images: number }> {
  if (githubStorageActive()) return (await import("./github-void.server")).getStats();
  const { data } = await supabaseAdmin.rpc("void_stats");
  const s = (data ?? {}) as { pastes?: number; images?: number };
  return { pastes: s.pastes ?? 0, images: s.images ?? 0 };
}

export async function getDbUptime(): Promise<number | null> {
  if (githubStorageActive()) return (await import("./github-void.server")).getDbUptime();
  const { data, error } = await supabaseAdmin.rpc("void_uptime");
  return error || typeof data !== "number" ? null : data;
}

// ---------- Named aliases ----------

export type AliasWriteResult = "ok" | "not-found" | "forbidden" | "target-not-found" | "conflict";

export async function createAlias(
  name: string,
  target: string,
  editKey: string,
): Promise<AliasWriteResult> {
  if (githubStorageActive())
    return (await import("./github-void.server")).createAlias(name, target, editKey);
  const editKeyHash = await sha256Hex(editKey);
  const { data: paste, error: pasteError } = await supabaseAdmin
    .from("pastes")
    .select("id, edit_key_hash")
    .eq("id", target)
    .maybeSingle();
  if (pasteError) throw new Error(pasteError.message);
  if (!paste) return "target-not-found";
  if (!paste.edit_key_hash || paste.edit_key_hash !== editKeyHash) return "forbidden";

  const { error } = await supabaseAdmin
    .from("aliases")
    .insert({ name, target, edit_key_hash: editKeyHash });
  if (error?.code === "23505") return "conflict";
  if (error) throw new Error(error.message);
  return "ok";
}

export async function updateAlias(
  name: string,
  target: string,
  editKey: string,
): Promise<AliasWriteResult> {
  if (githubStorageActive())
    return (await import("./github-void.server")).updateAlias(name, target, editKey);
  const editKeyHash = await sha256Hex(editKey);
  const { data: alias, error: aliasError } = await supabaseAdmin
    .from("aliases")
    .select("edit_key_hash")
    .eq("name", name)
    .maybeSingle();
  if (aliasError) throw new Error(aliasError.message);
  if (!alias) return "not-found";
  if (alias.edit_key_hash !== editKeyHash) return "forbidden";

  const { data: paste, error: pasteError } = await supabaseAdmin
    .from("pastes")
    .select("id")
    .eq("id", target)
    .maybeSingle();
  if (pasteError) throw new Error(pasteError.message);
  if (!paste) return "target-not-found";

  const { error } = await supabaseAdmin
    .from("aliases")
    .update({ target, updated_at: new Date().toISOString() })
    .eq("name", name);
  if (error) throw new Error(error.message);
  return "ok";
}

export async function getAliasContent(name: string): Promise<string | null> {
  if (githubStorageActive()) return (await import("./github-void.server")).getAliasContent(name);
  const { data, error } = await supabaseAdmin
    .from("aliases")
    .select("target")
    .eq("name", name)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return getPasteContent(data.target);
}

// ---------- Image packs ----------

async function storePackImages(images: PackImageInput[]) {
  const items: { file: string; image_id: string }[] = [];
  // Sequential uploads avoid opening dozens of storage requests in one edge invocation.
  for (const image of images) {
    const stored = await createImage(image);
    items.push({ file: image.file, image_id: stored.id });
  }
  return items;
}

export async function createPack(
  name: string,
  images: PackImageInput[],
): Promise<{ id: string; editKey: string }> {
  if (githubStorageActive()) return (await import("./github-void.server")).createPack(name, images);
  const editKey = newEditKey();
  const editKeyHash = await sha256Hex(editKey);
  const items = await storePackImages(images);

  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const { error } = await supabaseAdmin.rpc("create_pack", {
      _id: id,
      _name: name,
      _edit_key_hash: editKeyHash,
      _items: items,
    });
    if (!error) return { id, editKey };
    if (error.code === "23505") continue;
    throw new Error(error.message);
  }
  throw new Error("could not allocate pack id");
}

/** -1 = missing, 0 = forbidden, positive = new version. */
export async function updatePack(
  id: string,
  images: PackImageInput[],
  editKey: string,
): Promise<number> {
  if (githubStorageActive())
    return (await import("./github-void.server")).updatePack(id, images, editKey);
  const editKeyHash = await sha256Hex(editKey);
  const { data: pack, error: packError } = await supabaseAdmin
    .from("packs")
    .select("edit_key_hash")
    .eq("id", id)
    .maybeSingle();
  if (packError) throw new Error(packError.message);
  if (!pack) return -1;
  if (pack.edit_key_hash !== editKeyHash) return 0;

  const items = await storePackImages(images);
  const { data, error } = await supabaseAdmin.rpc("update_pack", {
    _id: id,
    _edit_key_hash: editKeyHash,
    _items: items,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function getPackManifest(id: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).getPackManifest(id);
  const { data: pack, error: packError } = await supabaseAdmin
    .from("packs")
    .select("id, version")
    .eq("id", id)
    .maybeSingle();
  if (packError) throw new Error(packError.message);
  if (!pack) return null;

  const { data: items, error: itemError } = await supabaseAdmin
    .from("pack_items")
    .select("file, image_id")
    .eq("pack_id", id)
    .order("file", { ascending: true });
  if (itemError) throw new Error(itemError.message);
  const ids = (items ?? []).map((item) => item.image_id);
  const { data: images, error: imageError } = await supabaseAdmin
    .from("images")
    .select("id, ext, size_bytes, width, height, content_hash")
    .in("id", ids);
  if (imageError) throw new Error(imageError.message);
  const byId = new Map((images ?? []).map((image) => [image.id, image]));

  return {
    id: pack.id,
    version: pack.version,
    files: (items ?? []).map((item) => {
      const image = byId.get(item.image_id);
      if (!image) throw new Error("pack image metadata is missing");
      return {
        file: item.file,
        ext: image.ext,
        width: image.width,
        height: image.height,
        bytes: image.size_bytes,
        sha256: image.content_hash,
      };
    }),
  };
}

export async function getPackFile(id: string, file: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).getPackFile(id, file);
  const { data: item, error: itemError } = await supabaseAdmin
    .from("pack_items")
    .select("image_id")
    .eq("pack_id", id)
    .eq("file", file)
    .maybeSingle();
  if (itemError) throw new Error(itemError.message);
  if (!item) return null;
  const { data: image, error: imageError } = await supabaseAdmin
    .from("images")
    .select("storage_path, mime_type, size_bytes")
    .eq("id", item.image_id)
    .maybeSingle();
  if (imageError) throw new Error(imageError.message);
  if (!image) return null;
  const blob = await downloadImage(image.storage_path);
  if (!blob) return null;
  return { blob, mimeType: image.mime_type, sizeBytes: image.size_bytes };
}

// ---------- Public library ----------

const PAGE_SIZE = 24;

function escapeLike(q: string) {
  // PostgREST filter syntax treats these as operators; drop them from search terms.
  return q.replace(/[\\%_,()*:"'.]/g, " ").trim();
}

export async function listPastes(page: number, q: string, language: string) {
  if (githubStorageActive())
    return (await import("./github-void.server")).listPastes(page, q, language);
  let query = supabaseAdmin
    .from("pastes")
    .select("id, title, language, preview, size_bytes, line_count, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (language) query = query.eq("language", language);
  if (q) {
    const e = escapeLike(q);
    query = query.or(`title.ilike.%${e}%,id.ilike.%${e}%,preview.ilike.%${e}%`);
  }
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, pageSize: PAGE_SIZE };
}

export async function listImages(page: number, q: string) {
  if (githubStorageActive()) return (await import("./github-void.server")).listImages(page, q);
  let query = supabaseAdmin
    .from("images")
    .select("id, ext, size_bytes, width, height, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (q) query = query.ilike("id", `%${escapeLike(q)}%`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], total: count ?? 0, pageSize: PAGE_SIZE };
}

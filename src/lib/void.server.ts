// Server-only data access for PasteVoid. Import dynamically from route handlers.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { IMAGE_BUCKET, newId, sha256Hex, type ParsedImage, type PasteInput } from "./void.shared";

/** Returns true when the caller is within the limit. Fails open if the limiter is unreachable. */
export async function allowRequest(ip: string, bucket: string, max: number, windowSeconds = 60) {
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

export async function createPaste(input: PasteInput): Promise<string> {
  const hash = await sha256Hex(
    `${input.title ?? ""}\u0000${input.language ?? ""}\u0000${input.content}`,
  );
  const existing = await supabaseAdmin
    .from("pastes")
    .select("id")
    .eq("content_hash", hash)
    .maybeSingle();
  if (existing.data) return existing.data.id;

  const size = new TextEncoder().encode(input.content).length;
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const { error } = await supabaseAdmin.from("pastes").insert({
      id,
      content: input.content,
      title: input.title,
      language: input.language,
      content_hash: hash,
      size_bytes: size,
      preview: input.content.slice(0, 400),
      line_count: input.content.split("\n").length,
    });
    if (!error) return id;
    if (error.code === "23505") {
      const again = await supabaseAdmin
        .from("pastes")
        .select("id")
        .eq("content_hash", hash)
        .maybeSingle();
      if (again.data) return again.data.id;
      continue; // id collision, retry
    }
    throw new Error(error.message);
  }
  throw new Error("could not allocate id");
}

export async function getPasteContent(id: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from("pastes").select("content").eq("id", id).maybeSingle();
  return data?.content ?? null;
}

export async function getPaste(id: string) {
  const { data } = await supabaseAdmin
    .from("pastes")
    .select("id, title, language, content, size_bytes, created_at")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function createImage(img: ParsedImage): Promise<{ id: string; ext: string }> {
  const hash = await sha256Hex(img.bytes);
  const existing = await supabaseAdmin
    .from("images")
    .select("id, ext")
    .eq("content_hash", hash)
    .maybeSingle();
  if (existing.data) return existing.data;

  const id = newId(10);
  const path = `${id}.${img.ext}`;
  const up = await supabaseAdmin.storage.from(IMAGE_BUCKET).upload(path, img.bytes, {
    contentType: img.mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (up.error) throw new Error(up.error.message);

  const { error } = await supabaseAdmin.from("images").insert({
    id,
    ext: img.ext,
    mime_type: img.mime,
    storage_path: path,
    content_hash: hash,
    size_bytes: img.bytes.length,
    width: img.width,
    height: img.height,
  });
  if (error) {
    if (error.code === "23505") {
      await supabaseAdmin.storage.from(IMAGE_BUCKET).remove([path]);
      const again = await supabaseAdmin
        .from("images")
        .select("id, ext")
        .eq("content_hash", hash)
        .maybeSingle();
      if (again.data) return again.data;
    }
    throw new Error(error.message);
  }
  return { id, ext: img.ext };
}

export async function getImageMeta(id: string) {
  const { data } = await supabaseAdmin
    .from("images")
    .select("id, ext, mime_type, size_bytes, width, height, created_at")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function downloadImage(path: string): Promise<Blob | null> {
  const { data, error } = await supabaseAdmin.storage.from(IMAGE_BUCKET).download(path);
  if (error || !data) return null;
  return data;
}

export async function getStats(): Promise<{ pastes: number; images: number }> {
  const { data } = await supabaseAdmin.rpc("void_stats");
  const s = (data ?? {}) as { pastes?: number; images?: number };
  return { pastes: s.pastes ?? 0, images: s.images ?? 0 };
}

export async function getDbUptime(): Promise<number | null> {
  const { data, error } = await supabaseAdmin.rpc("void_uptime");
  return error || typeof data !== "number" ? null : data;
}

const PAGE_SIZE = 24;

function escapeLike(q: string) {
  // PostgREST filter syntax treats these as operators; drop them from search terms.
  return q.replace(/[\\%_,()*:"'.]/g, " ").trim();
}

export async function listPastes(page: number, q: string, language: string) {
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

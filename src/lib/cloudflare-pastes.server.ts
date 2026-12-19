// Prepared adapter: not activated until D1 is provisioned and verified.
import { gzipSync, gunzipSync } from "node:zlib";
import { d1Query } from "./cloudflare-d1.server";
import { downloadR2Object, uploadR2Object } from "./cloudflare-r2.server";
import { newEditKey, newId, sha256Hex, type PasteInput } from "./void.shared";

interface PasteRow {
  id: string;
  title: string | null;
  language: string | null;
  content_hash: string;
  edit_key_hash: string;
  size_bytes: number;
  preview: string;
  line_count: number;
  created_at: string;
  version: number;
}

function contentPath(hash: string) {
  return `paste-bytes/sha256/${hash}.gz`;
}

async function storeText(content: string) {
  const hash = await sha256Hex(content);
  // Every matching text/version uses the same object, but separate edit identities.
  const bytes = gzipSync(new TextEncoder().encode(content));
  await uploadR2Object(contentPath(hash), new Blob([bytes], { type: "application/gzip" }));
  return hash;
}

async function readText(hash: string) {
  const blob = await downloadR2Object(contentPath(hash));
  if (!blob) throw new Error("Cloudflare paste content is missing");
  const content = new TextDecoder().decode(gunzipSync(new Uint8Array(await blob.arrayBuffer())));
  if ((await sha256Hex(content)) !== hash) throw new Error("Cloudflare paste checksum mismatch");
  return content;
}

async function row(id: string) {
  const rows = await d1Query<PasteRow>({ sql: "SELECT * FROM pastes WHERE id = ?", params: [id] });
  return rows[0] ?? null;
}

export async function createCloudflarePaste(input: PasteInput) {
  const hash = await storeText(input.content);
  const editKey = newEditKey();
  const keyHash = await sha256Hex(editKey);
  for (let attempt = 0; attempt < 3; attempt++) {
    const id = newId(10);
    const rows = await d1Query<{ id: string }>({
      sql: `INSERT INTO pastes (id,title,language,content_hash,edit_key_hash,size_bytes,preview,line_count,created_at)
        VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id`,
      params: [
        id,
        input.title ?? "",
        input.language ?? "",
        hash,
        keyHash,
        String(new TextEncoder().encode(input.content).length),
        input.content.slice(0, 400),
        String(input.content.split("\n").length),
        new Date().toISOString(),
      ],
    });
    if (rows.length) return { id, editKey };
  }
  throw new Error("could not allocate id");
}

export async function updateCloudflarePaste(id: string, content: string, editKey: string) {
  const existing = await row(id);
  if (!existing) return -1;
  const keyHash = await sha256Hex(editKey);
  if (!existing.edit_key_hash || keyHash !== existing.edit_key_hash) return 0;
  const hash = await storeText(content);
  // The update and version-history trigger run as one SQLite statement atomically.
  const rows = await d1Query<{ version: number }>({
    sql: `UPDATE pastes SET content_hash=?,size_bytes=?,preview=?,line_count=?,version=version+1
      WHERE id=? AND edit_key_hash=? RETURNING version`,
    params: [
      hash,
      String(new TextEncoder().encode(content).length),
      content.slice(0, 400),
      String(content.split("\n").length),
      id,
      keyHash,
    ],
  });
  return rows[0]?.version ?? 0;
}

export async function getCloudflarePaste(id: string) {
  const paste = await row(id);
  if (!paste) return null;
  return {
    id: paste.id,
    title: paste.title,
    language: paste.language,
    content: await readText(paste.content_hash),
    size_bytes: paste.size_bytes,
    created_at: paste.created_at,
    version: paste.version,
  };
}

export async function getCloudflarePasteContent(id: string, version?: number) {
  const rows = await d1Query<{ content_hash: string }>({
    sql:
      version === undefined
        ? "SELECT content_hash FROM pastes WHERE id=?"
        : "SELECT content_hash FROM paste_versions WHERE paste_id=? AND version=?",
    params: version === undefined ? [id] : [id, String(version)],
  });
  return rows[0] ? readText(rows[0].content_hash) : null;
}

export async function listCloudflarePasteVersions(id: string) {
  if (!(await row(id))) return null;
  return d1Query<{ version: number; createdAt: string; size: number }>({
    sql: "SELECT version,created_at AS createdAt,size_bytes AS size FROM paste_versions WHERE paste_id=? ORDER BY version",
    params: [id],
  });
}

export async function listCloudflarePastes(page: number, q: string, language: string) {
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where =
    "WHERE (?='' OR language=?) AND (?='' OR title LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\' OR preview LIKE ? ESCAPE '\\')";
  const params = [language, language, q, pattern, pattern, pattern];
  const counts = await d1Query<{ total: number }>({
    sql: `SELECT COUNT(*) AS total FROM pastes ${where}`,
    params,
  });
  const items = await d1Query<Omit<PasteRow, "content_hash" | "edit_key_hash" | "version">>({
    sql: `SELECT id,title,language,preview,size_bytes,line_count,created_at FROM pastes ${where} ORDER BY created_at DESC,id DESC LIMIT 24 OFFSET ?`,
    params: [...params, String(page * 24)],
  });
  return { items, total: counts[0]?.total ?? 0, pageSize: 24 };
}

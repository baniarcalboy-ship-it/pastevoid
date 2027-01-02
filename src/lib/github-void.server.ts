import { gzipSync, gunzipSync } from "node:zlib";
import {
  newId,
  newEditKey,
  sha256Hex,
  type PasteInput,
  type ParsedImage,
  type PackImageInput,
} from "./void.shared";
import {
  readRecord,
  readBytes,
  jsonChange,
  binaryChange,
  transaction,
  seal,
  unseal,
  type FileChange,
  type Snapshot,
} from "./github-storage.server";

type Kind = "pastes" | "images";
export interface Catalog {
  pastes: number;
  images: number;
  startedAt: string;
  ready: boolean;
}
export interface PasteSummary {
  id: string;
  title: string | null;
  language: string | null;
  size_bytes: number;
  preview: string;
  line_count: number;
  created_at: string;
}
export interface ImageSummary {
  id: string;
  ext: string;
  mime_type: string;
  size_bytes: number;
  width: number;
  height: number;
  created_at: string;
}
export interface Version {
  version: number;
  createdAt: string;
  size: number;
  path: string;
  sha256: string;
  ext?: string;
  mime?: string;
  width?: number;
  height?: number;
}
export interface PasteRecord extends PasteSummary {
  version: number;
  proof: string;
  indexPage: number;
  versions: Version[];
}
export interface ImageRecord extends ImageSummary {
  version: number;
  proof: string;
  indexPage: number;
  versions: Version[];
}
export interface AliasRecord {
  target: string;
  proof: string;
}
export interface PackRecord {
  id: string;
  name: string;
  version: number;
  proof: string;
  versions: { version: number; files: { file: string; image_id: string }[] }[];
}
export const recordPath = (kind: Kind, id: string) =>
  `paste/${kind}/records/${id.slice(0, 2)}/${id}.json`;
export const indexPath = (kind: Kind, page: number) =>
  `paste/${kind}/index/${Math.floor(page / 1000)}/${page}.json`;
export const catalogPath = "paste/catalog.json";
export async function getCatalog(ref?: string) {
  const catalog = await readRecord<Catalog>(catalogPath, ref);
  if (!catalog) throw new Error("GitHub catalog missing");
  return catalog;
}
export async function protectHash(hash: string, id: string) {
  return seal(new TextEncoder().encode(hash), `edit:${id}`);
}
async function owner(proof: string, id: string, key: string) {
  if (!proof) return false;
  return new TextDecoder().decode(await unseal(proof, `edit:${id}`)) === (await sha256Hex(key));
}
export async function textChange(
  content: string,
): Promise<{ file: FileChange; path: string; hash: string }> {
  const hash = await sha256Hex(content);
  const path = `paste/pastes/bytes/${hash.slice(0, 2)}/${hash}.gz.enc`;
  // Compression precedes encryption. Git compresses the transport-safe ciphertext file too.
  const stored = await readBytes(path);
  const encoded = stored
    ? new TextDecoder().decode(stored)
    : await seal(gzipSync(new TextEncoder().encode(content)), `text:${hash}`);
  return { file: { path, content: encoded }, path, hash };
}
async function textVersion(version: Version) {
  const encoded = await readBytes(version.path);
  if (!encoded) throw new Error("GitHub paste bytes missing");
  const text = new TextDecoder().decode(
    gunzipSync(await unseal(new TextDecoder().decode(encoded), `text:${version.sha256}`)),
  );
  if ((await sha256Hex(text)) !== version.sha256) throw new Error("Paste checksum mismatch");
  return text;
}
function pasteSummary(r: PasteRecord): PasteSummary {
  const { id, title, language, size_bytes, preview, line_count, created_at } = r;
  return { id, title, language, size_bytes, preview, line_count, created_at };
}
function imageSummary(r: ImageRecord): ImageSummary {
  const { id, ext, mime_type, size_bytes, width, height, created_at } = r;
  return { id, ext, mime_type, size_bytes, width, height, created_at };
}
async function addIndex(kind: Kind, summary: PasteSummary | ImageSummary, state: Snapshot) {
  const catalog = await getCatalog(state.ref);
  const page = Math.floor(catalog[kind] / 24);
  const items =
    (await readRecord<(PasteSummary | ImageSummary)[]>(indexPath(kind, page), state.ref)) ?? [];
  items.push(summary);
  catalog[kind]++;
  return {
    page,
    files: [jsonChange(indexPath(kind, page), items), jsonChange(catalogPath, catalog)],
  };
}
async function updateIndex(
  kind: Kind,
  page: number,
  summary: PasteSummary | ImageSummary,
  state: Snapshot,
) {
  const items = await readRecord<(PasteSummary | ImageSummary)[]>(indexPath(kind, page), state.ref);
  if (!items) throw new Error("GitHub library index missing");
  return jsonChange(
    indexPath(kind, page),
    items.map((v) => (v.id === summary.id ? summary : v)),
  );
}
export async function createPaste(input: PasteInput) {
  const id = newId();
  const editKey = newEditKey();
  const stored = await textChange(input.content);
  const created_at = new Date().toISOString();
  const size_bytes = new TextEncoder().encode(input.content).length;
  const proof = await protectHash(await sha256Hex(editKey), id);
  return transaction(async (state) => {
    if (await readRecord(recordPath("pastes", id), state.ref))
      throw new Error("Paste ID collision");
    const record: PasteRecord = {
      id,
      title: input.title,
      language: input.language,
      size_bytes,
      preview: input.content.slice(0, 400),
      line_count: input.content.split("\n").length,
      created_at,
      proof,
      version: 1,
      indexPage: 0,
      versions: [
        {
          version: 1,
          createdAt: created_at,
          size: size_bytes,
          path: stored.path,
          sha256: stored.hash,
        },
      ],
    };
    const index = await addIndex("pastes", pasteSummary(record), state);
    record.indexPage = index.page;
    return {
      files: [stored.file, jsonChange(recordPath("pastes", id), record), ...index.files],
      value: { id, editKey },
    };
  });
}
export async function updatePaste(id: string, content: string, editKey: string): Promise<number> {
  const initial = await readRecord<PasteRecord>(recordPath("pastes", id));
  if (!initial) return -1;
  if (!(await owner(initial.proof, id, editKey))) return 0;
  const stored = await textChange(content);
  return transaction(async (state) => {
    const record = await readRecord<PasteRecord>(recordPath("pastes", id), state.ref);
    if (!record) return { files: [], value: -1 };
    if (!(await owner(record.proof, id, editKey))) return { files: [], value: 0 };
    record.version++;
    record.size_bytes = new TextEncoder().encode(content).length;
    record.preview = content.slice(0, 400);
    record.line_count = content.split("\n").length;
    record.versions.push({
      version: record.version,
      createdAt: new Date().toISOString(),
      size: record.size_bytes,
      path: stored.path,
      sha256: stored.hash,
    });
    return {
      files: [
        stored.file,
        jsonChange(recordPath("pastes", id), record),
        await updateIndex("pastes", record.indexPage, pasteSummary(record), state),
      ],
      value: record.version,
    };
  });
}
export async function getPasteContent(id: string) {
  const record = await readRecord<PasteRecord>(recordPath("pastes", id));
  const v = record?.versions.at(-1);
  return v ? textVersion(v) : null;
}
export async function getPasteVersionContent(id: string, version: number) {
  const record = await readRecord<PasteRecord>(recordPath("pastes", id));
  const v = record?.versions.find((v) => v.version === version);
  return v ? textVersion(v) : null;
}
export async function listPasteVersions(id: string) {
  const record = await readRecord<PasteRecord>(recordPath("pastes", id));
  return record
    ? record.versions.map(({ version, createdAt, size }) => ({ version, createdAt, size }))
    : null;
}
export async function getPaste(id: string) {
  const record = await readRecord<PasteRecord>(recordPath("pastes", id));
  const v = record?.versions.at(-1);
  return record && v
    ? { ...pasteSummary(record), content: await textVersion(v), version: record.version }
    : null;
}

export async function imageChange(img: ParsedImage) {
  const hash = await sha256Hex(img.bytes);
  const path = `paste/images/bytes/${hash.slice(0, 2)}/${hash}.${img.ext}`;
  const file = await binaryChange(path, img.bytes);
  return { file, path, hash };
}
async function newImage(img: ParsedImage, editable: boolean) {
  const stored = await imageChange(img);
  const id = newId();
  const editKey = editable ? newEditKey() : "";
  const created_at = new Date().toISOString();
  const proof = editable ? await protectHash(await sha256Hex(editKey), id) : "";
  return transaction(async (state) => {
    const record: ImageRecord = {
      id,
      ext: img.ext,
      mime_type: img.mime,
      size_bytes: img.bytes.length,
      width: img.width ?? 0,
      height: img.height ?? 0,
      created_at,
      proof,
      version: 1,
      indexPage: 0,
      versions: [
        {
          version: 1,
          createdAt: created_at,
          size: img.bytes.length,
          path: stored.path,
          sha256: stored.hash,
          ext: img.ext,
          mime: img.mime,
          width: img.width ?? 0,
          height: img.height ?? 0,
        },
      ],
    };
    const index = await addIndex("images", imageSummary(record), state);
    record.indexPage = index.page;
    return {
      files: [stored.file, jsonChange(recordPath("images", id), record), ...index.files],
      value: { id, ext: img.ext, editKey },
    };
  });
}
export async function createImage(img: ParsedImage) {
  const { id, ext } = await newImage(img, false);
  return { id, ext };
}
export async function createEditableImage(img: ParsedImage) {
  return newImage(img, true);
}
export async function updateImage(id: string, img: ParsedImage, editKey: string): Promise<number> {
  const initial = await readRecord<ImageRecord>(recordPath("images", id));
  if (!initial) return -1;
  if (!(await owner(initial.proof, id, editKey))) return 0;
  const stored = await imageChange(img);
  return transaction(async (state) => {
    const record = await readRecord<ImageRecord>(recordPath("images", id), state.ref);
    if (!record) return { files: [], value: -1 };
    if (!(await owner(record.proof, id, editKey))) return { files: [], value: 0 };
    record.version++;
    record.ext = img.ext;
    record.mime_type = img.mime;
    record.size_bytes = img.bytes.length;
    record.width = img.width ?? 0;
    record.height = img.height ?? 0;
    record.versions.push({
      version: record.version,
      createdAt: new Date().toISOString(),
      size: img.bytes.length,
      path: stored.path,
      sha256: stored.hash,
      ext: img.ext,
      mime: img.mime,
      width: record.width,
      height: record.height,
    });
    return {
      files: [
        stored.file,
        jsonChange(recordPath("images", id), record),
        await updateIndex("images", record.indexPage, imageSummary(record), state),
      ],
      value: record.version,
    };
  });
}
export async function getImageMeta(id: string) {
  const record = await readRecord<ImageRecord>(recordPath("images", id));
  return record ? { ...imageSummary(record), version: record.version } : null;
}
export async function listImageVersions(id: string) {
  const record = await readRecord<ImageRecord>(recordPath("images", id));
  return record
    ? record.versions.map(({ version, createdAt, size, ext, width, height }) => ({
        version,
        createdAt,
        size,
        ext: ext ?? record.ext,
        width: width || null,
        height: height || null,
      }))
    : null;
}
export async function getImageFile(id: string, version: number | null, ext: string) {
  const record = await readRecord<ImageRecord>(recordPath("images", id));
  const v =
    version === null
      ? record?.versions.at(-1)
      : record?.versions.find((v) => v.version === version);
  if (!v || (version !== null && v.ext !== ext)) return null;
  const bytes = await readBytes(v.path);
  if (!bytes) return null;
  if ((await sha256Hex(bytes)) !== v.sha256) throw new Error("Image checksum mismatch");
  return { blob: new Blob([bytes as BufferSource]), mime: v.mime ?? "application/octet-stream" };
}
export async function downloadImage(path: string) {
  const bytes = await readBytes(path);
  return bytes ? new Blob([bytes as BufferSource]) : null;
}
export async function getStats() {
  const c = await getCatalog();
  return { pastes: c.pastes, images: c.images };
}
export async function getDbUptime() {
  const c = await getCatalog();
  return c.ready ? Math.max(0, Math.floor((Date.now() - Date.parse(c.startedAt)) / 1000)) : null;
}

const aliasPath = (name: string) => `paste/pastes/aliases/${name}.json`;
export type AliasWriteResult = "ok" | "not-found" | "forbidden" | "target-not-found" | "conflict";
export async function createAlias(
  name: string,
  target: string,
  editKey: string,
): Promise<AliasWriteResult> {
  return transaction<AliasWriteResult>(async (state) => {
    const paste = await readRecord<PasteRecord>(recordPath("pastes", target), state.ref);
    if (!paste) return { files: [], value: "target-not-found" };
    if (!(await owner(paste.proof, target, editKey))) return { files: [], value: "forbidden" };
    if (await readRecord(aliasPath(name), state.ref)) return { files: [], value: "conflict" };
    return {
      files: [
        jsonChange(aliasPath(name), {
          target,
          proof: await protectHash(await sha256Hex(editKey), `alias:${name}`),
        }),
      ],
      value: "ok",
    };
  });
}
export async function updateAlias(
  name: string,
  target: string,
  editKey: string,
): Promise<AliasWriteResult> {
  return transaction<AliasWriteResult>(async (state) => {
    const alias = await readRecord<AliasRecord>(aliasPath(name), state.ref);
    if (!alias) return { files: [], value: "not-found" };
    if (!(await owner(alias.proof, `alias:${name}`, editKey)))
      return { files: [], value: "forbidden" };
    if (!(await readRecord(recordPath("pastes", target), state.ref)))
      return { files: [], value: "target-not-found" };
    return { files: [jsonChange(aliasPath(name), { ...alias, target })], value: "ok" };
  });
}
export async function getAliasContent(name: string) {
  const alias = await readRecord<AliasRecord>(aliasPath(name));
  return alias ? getPasteContent(alias.target) : null;
}
const packPath = (id: string) => `paste/images/packs/${id}.json`;
async function packImages(images: PackImageInput[]) {
  const items: { file: string; image_id: string }[] = [];
  for (const image of images) {
    const r = await createImage(image);
    items.push({ file: image.file, image_id: r.id });
  }
  return items;
}
export async function createPack(name: string, images: PackImageInput[]) {
  const id = newId();
  const editKey = newEditKey();
  const files = await packImages(images);
  const proof = await protectHash(await sha256Hex(editKey), `pack:${id}`);
  return transaction(async () => ({
    files: [
      jsonChange(packPath(id), { id, name, version: 1, proof, versions: [{ version: 1, files }] }),
    ],
    value: { id, editKey },
  }));
}
export async function updatePack(
  id: string,
  images: PackImageInput[],
  editKey: string,
): Promise<number> {
  const initial = await readRecord<PackRecord>(packPath(id));
  if (!initial) return -1;
  if (!(await owner(initial.proof, `pack:${id}`, editKey))) return 0;
  const files = await packImages(images);
  return transaction(async (state) => {
    const pack = await readRecord<PackRecord>(packPath(id), state.ref);
    if (!pack) return { files: [], value: -1 };
    if (!(await owner(pack.proof, `pack:${id}`, editKey))) return { files: [], value: 0 };
    pack.version++;
    pack.versions.push({ version: pack.version, files });
    return { files: [jsonChange(packPath(id), pack)], value: pack.version };
  });
}
export async function getPackManifest(id: string) {
  const pack = await readRecord<PackRecord>(packPath(id));
  if (!pack) return null;
  const files = [];
  for (const item of pack.versions.at(-1)?.files ?? []) {
    const image = await readRecord<ImageRecord>(recordPath("images", item.image_id));
    const v = image?.versions.at(-1);
    if (!image || !v) throw new Error("Pack image missing");
    files.push({
      file: item.file,
      ext: image.ext,
      width: image.width,
      height: image.height,
      bytes: image.size_bytes,
      sha256: v.sha256,
    });
  }
  return { id, version: pack.version, files: files.sort((a, b) => a.file.localeCompare(b.file)) };
}
export async function getPackFile(id: string, file: string) {
  const pack = await readRecord<PackRecord>(packPath(id));
  const item = pack?.versions.at(-1)?.files.find((v) => v.file === file);
  if (!item) return null;
  const image = await getImageMeta(item.image_id);
  if (!image) return null;
  const r = await getImageFile(item.image_id, null, image.ext);
  return r ? { blob: r.blob, mimeType: r.mime, sizeBytes: r.blob.size } : null;
}
async function listing<T extends PasteSummary | ImageSummary>(
  kind: Kind,
  page: number,
  q: string,
  language = "",
) {
  const state = await getCatalog();
  const totalPages = Math.ceil(state[kind] / 24);
  let total = 0;
  const items: T[] = [];
  for (let p = totalPages - 1; p >= 0; p--) {
    const rows = await readRecord<T[]>(indexPath(kind, p));
    if (!rows) throw new Error("Library index missing");
    for (const r of [...rows].reverse()) {
      const text = "title" in r ? `${r.id} ${r.title ?? ""} ${r.preview}` : r.id;
      if (q && !text.toLowerCase().includes(q.toLowerCase())) continue;
      if (language && (!("language" in r) || r.language !== language)) continue;
      if (total >= page * 24 && items.length < 24) items.push(r);
      total++;
    }
    if (!q && !language && items.length === 24) return { items, total: state[kind], pageSize: 24 };
  }
  return { items, total, pageSize: 24 };
}
export async function listPastes(page: number, q: string, language: string) {
  return listing<PasteSummary>("pastes", page, q, language);
}
export async function listImages(page: number, q: string) {
  return listing<ImageSummary>("images", page, q);
}
export async function allowRequest(ip: string, bucket: string, max: number, windowSeconds = 60) {
  // Preserve the existing per-IP write rule without publishing recoverable IP hashes.
  const secret = process.env["GITHUB_STORAGE_ENCRYPTION_KEY"];
  if (!secret) throw new Error("Storage encryption missing");
  const hash = await sha256Hex(`${secret}:${bucket}:${ip}`);
  const path = `paste/limits/${hash.slice(0, 2)}/${hash}.json`;
  const now = Date.now();
  return transaction(async (state) => {
    const old = await readRecord<{ start: number; count: number }>(path, state.ref);
    const r = old && now - old.start < windowSeconds * 1000 ? old : { start: now, count: 0 };
    if (r.count >= max) return { files: [], value: false };
    r.count++;
    return { files: [jsonChange(path, r)], value: true };
  });
}

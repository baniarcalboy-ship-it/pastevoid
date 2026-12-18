// Pure, runtime-agnostic helpers shared by the API routes and tests.

export const MAX_PASTE_CHARS = 2_000_000;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PACK_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_PACK_IMAGES = 40;
export const WRITE_RATE_LIMIT = 30;
export const IMAGE_BUCKET = "void-images";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
};

export const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/bmp": "bmp",
} as const;
export type ImageMime = keyof typeof IMAGE_TYPES;
export type ImageExt = (typeof IMAGE_TYPES)[ImageMime];

export const EXT_TO_MIME: Record<string, ImageMime> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  bmp: "image/bmp",
};

export const SUPPORTED_IMAGE_LABEL = "PNG, JPEG, WebP, GIF, AVIF or BMP";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extra },
  });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** URL-safe random alphanumeric ID using rejection sampling (no modulo bias). */
export function newId(length = 10): string {
  let out = "";
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of bytes) {
      if (b < 248 && out.length < length) out += ALPHABET[b % 62];
    }
  }
  return out;
}

export const ID_RE = /^[A-Za-z0-9]{6,32}$/;
export const ALIAS_NAME_RE = /^[a-z0-9-]{3,40}$/;
export const PACK_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;

/** Long capability secret. Only its SHA-256 hash is stored. */
export function newEditKey(): string {
  return newId(48);
}

export function parseVersionedPasteId(
  value: string,
): { id: string; version: number | null } | null {
  const match = /^([A-Za-z0-9]{6,32})(?:@([1-9]\d{0,8}))?$/.exec(value);
  if (!match?.[1]) return null;
  return { id: match[1], version: match[2] ? Number(match[2]) : null };
}

export function rawTextResponse(content: string, versioned = false): Response {
  return new Response(content, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

export function parseVersionedImageFile(value: string) {
  const match = /^([A-Za-z0-9]{6,32})(?:@([1-9]\d{0,8}))?\.(png|jpg|webp|gif|avif|bmp)$/.exec(
    value,
  );
  if (!match?.[1] || !match[3]) return null;
  return { id: match[1], version: match[2] ? Number(match[2]) : null, ext: match[3] };
}

export function imageResponse(blob: Blob, mime: string, versioned = false): Response {
  return new Response(blob.stream(), {
    headers: {
      ...CORS_HEADERS,
      "Content-Type": mime,
      "Content-Length": String(blob.size),
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Public https origin of the incoming request (honours proxy headers). */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || url.host;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return `${isLocal ? url.protocol.replace(":", "") : "https"}://${host}`;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

// ---------- Paste validation ----------

export interface PasteInput {
  content: string;
  title: string | null;
  language: string | null;
}

export function validatePaste(body: unknown): PasteInput {
  if (!body || typeof body !== "object") throw new ApiError(400, "body must be a JSON object");
  const b = body as { content?: unknown; title?: unknown; language?: unknown };
  if (typeof b.content !== "string")
    throw new ApiError(400, "content is required and must be a string");
  const content = b.content;
  if (content.trim().length === 0) throw new ApiError(400, "content must not be empty");
  if (content.length > MAX_PASTE_CHARS)
    throw new ApiError(400, `content exceeds ${MAX_PASTE_CHARS} characters`);
  if (content.includes("\u0000"))
    throw new ApiError(400, "content must not contain NUL characters");
  const opt = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
  return {
    content,
    title: opt(b.title, 200),
    language: opt(b.language, 32)?.toLowerCase() ?? null,
  };
}

// ---------- Image parsing ----------

export interface ParsedImage {
  bytes: Uint8Array;
  mime: ImageMime;
  ext: ImageExt;
  width: number | null;
  height: number | null;
}

const DATA_URL_RE = /^(?:data:)?([a-z]+\/[a-z0-9.+-]+)?(?:;[a-z0-9=-]+)*;base64,/i;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function sniffImage(bytes: Uint8Array): ImageMime | null {
  const at = (i: number) => bytes[i] ?? -1;
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return "image/png";
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (at(0) === 0x47 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x38) return "image/gif";
  if (
    at(0) === 0x52 &&
    at(1) === 0x49 &&
    at(2) === 0x46 &&
    at(3) === 0x46 &&
    at(8) === 0x57 &&
    at(9) === 0x45 &&
    at(10) === 0x42 &&
    at(11) === 0x50
  )
    return "image/webp";
  if (
    at(4) === 0x66 &&
    at(5) === 0x74 &&
    at(6) === 0x79 &&
    at(7) === 0x70 &&
    at(8) === 0x61 &&
    at(9) === 0x76 &&
    at(10) === 0x69 &&
    (at(11) === 0x66 || at(11) === 0x73)
  )
    return "image/avif";
  if (at(0) === 0x42 && at(1) === 0x4d && bytes.length > 26) return "image/bmp";
  return null;
}

export function imageDimensions(
  bytes: Uint8Array,
  mime: ImageMime,
): { width: number; height: number } | null {
  const at = (i: number) => bytes[i] ?? 0;
  const u16be = (o: number) => (at(o) << 8) | at(o + 1);
  const u16le = (o: number) => at(o) | (at(o + 1) << 8);
  const u24le = (o: number) => at(o) | (at(o + 1) << 8) | (at(o + 2) << 16);
  const u32be = (o: number) =>
    ((at(o) << 24) | (at(o + 1) << 16) | (at(o + 2) << 8) | at(o + 3)) >>> 0;
  if (mime === "image/png") return { width: u32be(16), height: u32be(20) };
  if (mime === "image/gif") return { width: u16le(6), height: u16le(8) };
  if (mime === "image/jpeg") {
    let o = 2;
    while (o + 9 < bytes.length) {
      if (at(o) !== 0xff) {
        o++;
        continue;
      }
      const marker = at(o + 1);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { height: u16be(o + 5), width: u16be(o + 7) };
      o += 2 + u16be(o + 2);
    }
    return null;
  }
  if (mime === "image/bmp") {
    const i32 = (o: number) => at(o) | (at(o + 1) << 8) | (at(o + 2) << 16) | (at(o + 3) << 24);
    return { width: Math.abs(i32(18)), height: Math.abs(i32(22)) };
  }
  if (mime === "image/avif") return null;
  const chunk = String.fromCharCode(at(12), at(13), at(14), at(15));
  if (chunk === "VP8 ") return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
  if (chunk === "VP8L") {
    const n = (at(21) | (at(22) << 8) | (at(23) << 16) | (at(24) << 24)) >>> 0;
    return { width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { width: 1 + u24le(24), height: 1 + u24le(27) };
  return null;
}

/** Accepts { image } or { imageBase64, mimeType }, data URLs with/without "data:", or raw base64. */
export function parseImagePayload(body: unknown, maxBytes = MAX_IMAGE_BYTES): ParsedImage {
  if (!body || typeof body !== "object") throw new ApiError(400, "body must be a JSON object");
  const b = body as { image?: unknown; imageBase64?: unknown; mimeType?: unknown };
  const raw =
    typeof b.image === "string"
      ? b.image
      : typeof b.imageBase64 === "string"
        ? b.imageBase64
        : null;
  if (!raw || !raw.trim()) throw new ApiError(400, "image or imageBase64 is required");

  let declared =
    typeof b.mimeType === "string" && b.mimeType.trim() ? b.mimeType.trim().toLowerCase() : null;
  let payload = raw.trim();
  const m = DATA_URL_RE.exec(payload);
  if (m) {
    if (m[1]) declared = m[1].toLowerCase();
    payload = payload.slice(m[0].length);
  }
  declared ??= "image/png";
  if (declared === "image/jpg") declared = "image/jpeg";
  if (declared === "image/x-ms-bmp" || declared === "image/x-bmp") declared = "image/bmp";
  if (!(declared in IMAGE_TYPES))
    throw new ApiError(
      400,
      `unsupported image type "${declared}" (use png, jpeg, webp, gif, avif or bmp)`,
    );

  payload = payload.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload)) throw new ApiError(400, "image is not valid base64");
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const estimated = Math.floor((payload.length * 3) / 4) - padding;
  const maxMb = Math.floor(maxBytes / (1024 * 1024));
  if (estimated > maxBytes) throw new ApiError(413, `image exceeds ${maxMb} MB`);
  while (payload.length % 4) payload += "=";

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(payload);
  } catch {
    throw new ApiError(400, "image is not valid base64");
  }
  if (bytes.length === 0) throw new ApiError(400, "image is empty");
  if (bytes.length > maxBytes) throw new ApiError(413, `image exceeds ${maxMb} MB`);

  const actual = sniffImage(bytes);
  if (!actual) throw new ApiError(400, `data is not a ${SUPPORTED_IMAGE_LABEL} image`);
  const dims = imageDimensions(bytes, actual);
  return {
    bytes,
    mime: actual,
    ext: IMAGE_TYPES[actual],
    width: dims?.width ?? null,
    height: dims?.height ?? null,
  };
}

// ---------- Edit keys, aliases and packs ----------

export function requireEditKey(body: unknown): string {
  const key = body && typeof body === "object" ? (body as { editKey?: unknown }).editKey : null;
  if (typeof key !== "string" || key.length < 16 || key.length > 256)
    throw new ApiError(403, "forbidden");
  return key;
}

export function validatePasteTarget(body: unknown): string {
  const target = body && typeof body === "object" ? (body as { target?: unknown }).target : null;
  if (typeof target !== "string" || !ID_RE.test(target))
    throw new ApiError(400, "target must be a valid paste id");
  return target;
}

export function validateAliasName(name: string): string {
  if (!ALIAS_NAME_RE.test(name))
    throw new ApiError(400, "name must be 3–40 characters using only a-z, 0-9 and hyphens");
  return name;
}

export interface PackImageInput extends ParsedImage {
  file: string;
}

export function validatePackName(body: unknown): string {
  const name = body && typeof body === "object" ? (body as { name?: unknown }).name : null;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80)
    throw new ApiError(400, "name is required and must be 1–80 characters");
  return name.trim();
}

export function parsePackImages(body: unknown): PackImageInput[] {
  const images = body && typeof body === "object" ? (body as { images?: unknown }).images : null;
  if (!Array.isArray(images) || images.length < 1 || images.length > MAX_PACK_IMAGES)
    throw new ApiError(400, `images must contain 1–${MAX_PACK_IMAGES} images`);
  const seen = new Set<string>();
  return images.map((entry) => {
    if (!entry || typeof entry !== "object")
      throw new ApiError(400, "each image must be an object");
    const file = (entry as { file?: unknown }).file;
    if (typeof file !== "string" || !PACK_FILE_RE.test(file) || file === "." || file === "..")
      throw new ApiError(400, "file must be a safe filename of 1–120 characters");
    if (seen.has(file)) throw new ApiError(400, `duplicate file "${file}"`);
    seen.add(file);
    return { file, ...parseImagePayload(entry, MAX_PACK_IMAGE_BYTES) };
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

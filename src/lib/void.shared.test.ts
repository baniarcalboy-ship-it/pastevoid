import { describe, expect, it } from "vitest";
import {
  ALIAS_NAME_RE,
  ApiError,
  MAX_PACK_IMAGE_BYTES,
  newEditKey,
  newId,
  imageResponse,
  parseImagePayload,
  parsePackImages,
  parseVersionedImageFile,
  parseVersionedPasteId,
  rawTextResponse,
  requireEditKey,
  validateAliasName,
  validatePaste,
} from "./void.shared";

// 1x1 transparent PNG
const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function errStatus(fn: () => unknown): number | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof ApiError ? e.status : -1;
  }
}

describe("paste rules", () => {
  it("rejects whitespace-only content with 400", () => {
    expect(errStatus(() => validatePaste({ content: "  \n\t " }))).toBe(400);
  });
  it("rejects content over 2,000,000 chars with 400", () => {
    expect(errStatus(() => validatePaste({ content: "a".repeat(2_000_001) }))).toBe(400);
  });
  it("accepts exactly 2,000,000 chars and keeps content untouched", () => {
    const content = "a".repeat(1_999_999) + "\n";
    expect(validatePaste({ content }).content).toBe(content);
  });
});

describe("image rules", () => {
  it("accepts shape A: { image: data URL }", () => {
    expect(parseImagePayload({ image: `data:image/png;base64,${PNG_B64}` }).ext).toBe("png");
  });
  it("accepts shape B: { imageBase64, mimeType }", () => {
    expect(
      parseImagePayload({ imageBase64: `data:image/png;base64,${PNG_B64}`, mimeType: "image/png" })
        .mime,
    ).toBe("image/png");
  });
  it("accepts raw base64 and a data URL without the data: prefix", () => {
    expect(parseImagePayload({ imageBase64: PNG_B64 }).ext).toBe("png");
    expect(parseImagePayload({ image: `image/png;base64,${PNG_B64}` }).ext).toBe("png");
  });
  it("reads PNG dimensions", () => {
    const img = parseImagePayload({ image: PNG_B64 });
    expect([img.width, img.height]).toEqual([1, 1]);
  });
  it("rejects unsupported types with 400", () => {
    expect(
      errStatus(() => parseImagePayload({ imageBase64: PNG_B64, mimeType: "image/tiff" })),
    ).toBe(400);
    expect(errStatus(() => parseImagePayload({ image: btoa("not an image at all") }))).toBe(400);
  });
  it("rejects images over 10 MB with 413", () => {
    const big = "A".repeat(Math.ceil(((10 * 1024 * 1024 + 10) * 4) / 3));
    expect(errStatus(() => parseImagePayload({ image: big }))).toBe(413);
  });
});

function streamedBlob(content: string): Blob {
  // jsdom's Blob omits stream(), while the worker runtime and browsers provide it.
  return Object.defineProperty(new Blob([content]), "stream", {
    value: () => new Response(content).body,
  });
}

describe("editable image rules", () => {
  it("parses latest and numbered image URLs without changing their IDs", () => {
    expect(parseVersionedImageFile("ab12Cd34Ef.png")).toEqual({
      id: "ab12Cd34Ef",
      version: null,
      ext: "png",
    });
    expect(parseVersionedImageFile("ab12Cd34Ef@12.webp")).toEqual({
      id: "ab12Cd34Ef",
      version: 12,
      ext: "webp",
    });
    expect(parseVersionedImageFile("ab12Cd34Ef@0.png")).toBeNull();
    expect(parseVersionedImageFile("ab12Cd34Ef.svg")).toBeNull();
  });

  it("caches the latest image briefly and numbered versions forever", () => {
    const latest = imageResponse(streamedBlob("latest"), "image/png");
    expect(latest.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(latest.headers.get("Content-Type")).toBe("image/png");
    const old = imageResponse(streamedBlob("old"), "image/webp", true);
    expect(old.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(old.headers.get("Content-Type")).toBe("image/webp");
  });
});

describe("extra formats", () => {
  it("accepts BMP and reads its size", () => {
    const bmp = new Uint8Array(58);
    bmp.set([0x42, 0x4d]);
    bmp.set([2, 0, 0, 0], 18);
    bmp.set([3, 0, 0, 0], 22);
    const img = parseImagePayload({
      imageBase64: btoa(String.fromCharCode(...bmp)),
      mimeType: "image/bmp",
    });
    expect([img.ext, img.width, img.height]).toEqual(["bmp", 2, 3]);
  });
  it("accepts AVIF", () => {
    const avif = new Uint8Array(32);
    avif.set([0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
    expect(
      parseImagePayload({ image: `data:image/avif;base64,${btoa(String.fromCharCode(...avif))}` })
        .ext,
    ).toBe("avif");
  });
});

describe("ids", () => {
  it("are 10 url-safe alphanumeric chars", () => {
    for (let i = 0; i < 50; i++) expect(newId()).toMatch(/^[A-Za-z0-9]{10}$/);
  });
  it("creates long, distinct edit secrets", () => {
    const a = newEditKey();
    expect(a).toMatch(/^[A-Za-z0-9]{48}$/);
    expect(newEditKey()).not.toBe(a);
  });
});

describe("editable paste rules", () => {
  it("rejects a missing or short edit key with 403 forbidden", () => {
    expect(errStatus(() => requireEditKey({ content: "hello" }))).toBe(403);
    expect(errStatus(() => requireEditKey({ editKey: "short" }))).toBe(403);
  });
  it("parses latest and positive versioned raw IDs", () => {
    expect(parseVersionedPasteId("ab12Cd34Ef")).toEqual({ id: "ab12Cd34Ef", version: null });
    expect(parseVersionedPasteId("ab12Cd34Ef@2")).toEqual({ id: "ab12Cd34Ef", version: 2 });
    expect(parseVersionedPasteId("ab12Cd34Ef@0")).toBeNull();
  });
  it("caches latest content for 60 seconds and versions forever", () => {
    expect(rawTextResponse("latest").headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(rawTextResponse("old", true).headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });
});

describe("alias rules", () => {
  it("accepts 3–40 lowercase letters, numbers and hyphens", () => {
    expect(validateAliasName("voidhub-ui")).toBe("voidhub-ui");
    expect(ALIAS_NAME_RE.test("a".repeat(40))).toBe(true);
  });
  it("rejects short, long and unsafe alias names with 400", () => {
    expect(errStatus(() => validateAliasName("ab"))).toBe(400);
    expect(errStatus(() => validateAliasName("a".repeat(41)))).toBe(400);
    expect(errStatus(() => validateAliasName("VoidHub/UI"))).toBe(400);
  });
});

describe("image pack rules", () => {
  it("accepts a named safe file and parses its exact image bytes", () => {
    const [image] = parsePackImages({
      images: [{ file: "snow-1.png", imageBase64: PNG_B64, mimeType: "image/png" }],
    });
    expect(image?.file).toBe("snow-1.png");
    expect(image?.bytes.length).toBeGreaterThan(0);
  });
  it("rejects more than 40 images with 400", () => {
    const images = Array.from({ length: 41 }, (_, i) => ({ file: `${i}.png`, image: PNG_B64 }));
    expect(errStatus(() => parsePackImages({ images }))).toBe(400);
  });
  it("rejects pack images over 2 MB with 413", () => {
    const big = "A".repeat(Math.ceil(((MAX_PACK_IMAGE_BYTES + 10) * 4) / 3));
    expect(errStatus(() => parsePackImages({ images: [{ file: "big.png", image: big }] }))).toBe(
      413,
    );
  });
  it("rejects duplicate and unsafe filenames with 400", () => {
    const item = { file: "snow.png", image: PNG_B64 };
    expect(errStatus(() => parsePackImages({ images: [item, item] }))).toBe(400);
    expect(errStatus(() => parsePackImages({ images: [{ ...item, file: "../secret.png" }] }))).toBe(
      400,
    );
  });
});

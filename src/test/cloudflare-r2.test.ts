import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadR2Object, r2Configured, uploadR2Object } from "@/lib/cloudflare-r2.server";

const originalFetch = globalThis.fetch;

function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

beforeEach(() => {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "023e105f4ecef8ad9ca31a8372d0c353");
  vi.stubEnv("CLOUDFLARE_API_KEY", "connection-test-key");
  vi.stubEnv("LOVABLE_API_KEY", "gateway-test-key");
  vi.stubEnv("CLOUDFLARE_R2_BUCKET", "pastevoid");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  globalThis.fetch = originalFetch;
});

describe("Cloudflare R2 storage", () => {
  it("requires an account ID before switching storage", () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "");
    expect(r2Configured()).toBe(false);
  });

  it("uploads the exact bytes without base64 encoding", async () => {
    const bytes = new Uint8Array([0, 1, 2, 127, 128, 255]);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, result: { etag: "test" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await uploadR2Object("sha256/ab.png", new Blob([bytes], { type: "image/png" }));

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/cloudflare/client/v4/accounts/");
    expect(url).toContain("/r2/buckets/pastevoid/objects/sha256/ab.png");
    expect(init.method).toBe("PUT");
    expect(init.body).toBeInstanceOf(Blob);
    expect(await blobBytes(init.body as Blob)).toEqual(bytes);
    expect(new Headers(init.headers).get("Content-Type")).toBe("image/png");
  });

  it("downloads exact bytes and treats a missing object as null", async () => {
    const bytes = new Uint8Array([255, 0, 128, 1]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(bytes, { status: 200 })));
    const stored = await downloadR2Object("sha256/ab.png");
    expect(stored).not.toBeNull();
    expect(await blobBytes(stored as Blob)).toEqual(bytes);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    expect(await downloadR2Object("sha256/missing.png")).toBeNull();
  });
});

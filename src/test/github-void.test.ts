import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
const store = vi.hoisted(() => ({
  readRecord: vi.fn(),
  readBytes: vi.fn(),
  binaryChange: vi.fn(),
  transaction: vi.fn(),
  seal: vi.fn(),
  unseal: vi.fn(),
}));
vi.mock("@/lib/github-storage.server", () => ({
  ...store,
  jsonChange: (path: string, value: unknown) => ({ path, content: JSON.stringify(value) }),
}));
import {
  updatePaste,
  updateImage,
  getPasteVersionContent,
  listPastes,
  textChange,
} from "@/lib/github-void.server";
import { sha256Hex } from "@/lib/void.shared";
import { gzipSync, gunzipSync } from "node:zlib";
vi.stubGlobal("crypto", webcrypto);
afterEach(() => vi.resetAllMocks());
describe("GitHub PasteVoid rules", () => {
  it("denies incorrect paste edit keys before storing content", async () => {
    store.readRecord.mockResolvedValue({ proof: "cipher" });
    store.unseal.mockResolvedValue(new TextEncoder().encode(await sha256Hex("owner")));
    expect(await updatePaste("abc123", "new", "wrong")).toBe(0);
    expect(store.seal).not.toHaveBeenCalled();
    expect(store.transaction).not.toHaveBeenCalled();
  });
  it("denies incorrect image edit keys before uploading bytes", async () => {
    store.readRecord.mockResolvedValue({ proof: "cipher" });
    store.unseal.mockResolvedValue(new TextEncoder().encode(await sha256Hex("owner")));
    expect(
      await updateImage(
        "abc123",
        { bytes: new Uint8Array([1]), ext: "png", mime: "image/png", width: 1, height: 1 },
        "wrong",
      ),
    ).toBe(0);
    expect(store.binaryChange).not.toHaveBeenCalled();
  });
  it("reads numbered versions rather than the latest", async () => {
    const content = " exact 🌎\r\n";
    store.readRecord.mockResolvedValue({
      versions: [
        { version: 1, path: "old", sha256: await sha256Hex(content) },
        { version: 2, path: "new" },
      ],
    });
    store.readBytes.mockResolvedValue(new TextEncoder().encode("encrypted"));
    store.unseal.mockResolvedValue(gzipSync(content));
    expect(await getPasteVersionContent("abc123", 1)).toBe(content);
    expect(store.readBytes).toHaveBeenCalledWith("old");
  });
  it("compresses text before protecting it in the public repository", async () => {
    store.readBytes.mockResolvedValue(null);
    store.seal.mockResolvedValue("encrypted");
    const content = "hello 🌎\n".repeat(100);
    const result = await textChange(content);
    expect(gunzipSync(store.seal.mock.calls[0]?.[0]).toString()).toBe(content);
    expect(result.file.content).toBe("encrypted");
    expect(result.path).toMatch(/^paste\/pastes\/bytes\//);
  });
  it("searches every catalog page without reading paste contents", async () => {
    store.readRecord.mockImplementation(async (path: string) =>
      path === "paste/catalog.json"
        ? { pastes: 25, images: 0 }
        : path.endsWith("/1.json")
          ? [{ id: "new", title: "other", preview: "" }]
          : [{ id: "old", title: "find me", preview: "", language: "lua" }],
    );
    const r = await listPastes(0, "find", "lua");
    expect(r.items.map((v) => v.id)).toEqual(["old"]);
    expect(r.total).toBe(1);
    expect(store.readBytes).not.toHaveBeenCalled();
  });
});

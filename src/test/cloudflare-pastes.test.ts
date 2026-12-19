import { Blob as NodeBlob } from "node:buffer";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "@/lib/void.shared";
import { d1Configured, d1Query } from "@/lib/cloudflare-d1.server";

const storage = vi.hoisted(() => ({ upload: vi.fn(), download: vi.fn() }));
vi.mock("@/lib/cloudflare-r2.server", () => ({
  uploadR2Object: storage.upload,
  downloadR2Object: storage.download,
}));
import {
  createCloudflarePaste,
  getCloudflarePasteContent,
  updateCloudflarePaste,
} from "@/lib/cloudflare-pastes.server";

function configure() {
  vi.stubGlobal("Blob", NodeBlob);
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account");
  vi.stubEnv("CLOUDFLARE_D1_DATABASE_ID", "test-database");
  vi.stubEnv("CLOUDFLARE_API_KEY", "test-connection");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
}
function reply(results: unknown[]) {
  return new Response(JSON.stringify({ success: true, result: [{ success: true, results }] }));
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Cloudflare paste preparation", () => {
  it("does not activate without a provisioned database", () => {
    configure();
    vi.stubEnv("CLOUDFLARE_D1_DATABASE_ID", "");
    expect(d1Configured()).toBe(false);
  });
  it("queries through the gateway with bound parameters", async () => {
    configure();
    const fetch = vi.fn().mockResolvedValue(reply([{ id: "abc" }]));
    vi.stubGlobal("fetch", fetch);
    expect(await d1Query({ sql: "SELECT id FROM pastes WHERE id=?", params: ["abc"] })).toEqual([
      { id: "abc" },
    ]);
    expect(fetch.mock.calls[0]?.[0]).toContain(
      "/cloudflare/client/v4/accounts/test-account/d1/database/test-database/query",
    );
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({
      sql: "SELECT id FROM pastes WHERE id=?",
      params: ["abc"],
    });
  });
  it("does not retry or hide Cloudflare permission failures", async () => {
    configure();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValue(new Response("Authentication error", { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    await expect(d1Query({ sql: "SELECT 1" })).rejects.toThrow("[401]: Authentication error");
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
  it("stores exact Unicode text as compressed bytes and only hashes edit keys", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply([{ id: "allocated" }])));
    const content = " \nhello 🌎\r\n你好\t";
    const result = await createCloudflarePaste({ content, title: null, language: null });
    const [path, blob] = storage.upload.mock.calls[0] as [string, Blob];
    expect(path).toBe(`paste-bytes/sha256/${await sha256Hex(content)}.gz`);
    expect(gunzipSync(new Uint8Array(await blob.arrayBuffer())).toString("utf8")).toBe(content);
    const statement = JSON.parse(vi.mocked(fetch).mock.calls[0]?.[1]?.body as string);
    expect(statement.params).toContain(await sha256Hex(result.editKey));
    expect(statement.params).not.toContain(result.editKey);
    storage.download.mockResolvedValue(blob);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(reply([{ content_hash: await sha256Hex(content) }])),
    );
    expect(await getCloudflarePasteContent("allocated", 1)).toBe(content);
  });
  it("forbids wrong keys before storing replacement bytes", async () => {
    configure();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(reply([{ edit_key_hash: await sha256Hex("owner") }])),
    );
    expect(await updateCloudflarePaste("abc", "replacement", "intruder")).toBe(0);
    expect(storage.upload).not.toHaveBeenCalled();
  });
  it("keeps versions immutable and increments edits atomically in SQLite", () => {
    const schema = readFileSync("scripts/cloudflare-pastes.sql", "utf8");
    const output = execFileSync(
      "python3",
      [
        "-c",
        `import sqlite3,sys,json
c=sqlite3.connect(':memory:')
c.executescript(sys.stdin.read())
c.execute("INSERT INTO pastes VALUES ('abc','','','hash1','owner',3,'one',1,'2026-12-18',1)")
for h in ['hash2','hash3']:
 c.execute("UPDATE pastes SET content_hash=?,version=version+1 WHERE id='abc' AND edit_key_hash='owner'",(h,))
c.execute("UPDATE pastes SET content_hash='attack',version=version+1 WHERE id='abc' AND edit_key_hash='wrong'")
print(json.dumps(c.execute('SELECT version,content_hash FROM paste_versions ORDER BY version').fetchall()))`,
      ],
      { input: schema, encoding: "utf8" },
    );
    expect(JSON.parse(output)).toEqual([
      [1, "hash1"],
      [2, "hash2"],
      [3, "hash3"],
    ]);
  });
});

import { webcrypto } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { seal, unseal, transaction, githubRequest, GitHubError } from "@/lib/github-storage.server";
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("GITHUB_STORAGE_ENCRYPTION_KEY", "test-only-encryption-key");
  vi.stubEnv("GITHUB_API_KEY", "test-connection");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe("GitHub storage safety", () => {
  it("encrypts exact bytes and prevents changing the record identity", async () => {
    const bytes = new TextEncoder().encode("a private edit-key hash 🌎");
    const encoded = await seal(bytes, "paste:A");
    expect(encoded).not.toContain("private");
    expect(Array.from(await unseal(encoded, "paste:A"))).toEqual(Array.from(bytes));
    await expect(unseal(encoded, "paste:B")).rejects.toThrow();
  });
  it("never force-pushes updates and preserves unrelated files through base trees", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply({ object: { sha: "head1" } }))
      .mockResolvedValueOnce(reply({ tree: { sha: "tree1" } }))
      .mockResolvedValueOnce(reply({ sha: "tree2" }))
      .mockResolvedValueOnce(reply({ sha: "commit2" }))
      .mockResolvedValueOnce(reply({}));
    vi.stubGlobal("fetch", fetch);
    expect(
      await transaction(async () => ({
        files: [{ path: "paste/pastes/a.txt", content: "exact" }],
        value: 2,
      })),
    ).toBe(2);
    expect(JSON.parse(fetch.mock.calls[2]?.[1]?.body)).toMatchObject({ base_tree: "tree1" });
    expect(JSON.parse(fetch.mock.calls[4]?.[1]?.body)).toEqual({ sha: "commit2", force: false });
  });
  it("re-evaluates ownership and versions after a concurrent update", async () => {
    const fetch = vi.fn();
    for (const r of [
      reply({ object: { sha: "h1" } }),
      reply({ tree: { sha: "t1" } }),
      reply({ sha: "t2" }),
      reply({ sha: "c2" }),
      reply({ message: "race" }, 422),
      reply({ object: { sha: "h2" } }),
      reply({ tree: { sha: "t2" } }),
      reply({ object: { sha: "h2" } }),
      reply({ tree: { sha: "t2" } }),
    ])
      fetch.mockResolvedValueOnce(r);
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const prepare = vi
      .fn()
      .mockResolvedValueOnce({ files: [{ path: "paste/pastes/a", content: "v2" }], value: 2 })
      .mockResolvedValueOnce({ files: [], value: 0 });
    expect(await transaction(prepare)).toBe(0);
    expect(prepare.mock.calls.map((c) => c[0].ref)).toEqual(["h1", "h2"]);
  });
  it("surfaces provider failures and never falls back to a direct API", async () => {
    const fetch = vi.fn().mockResolvedValue(reply({ message: "rate limited" }, 429));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(githubRequest("git/refs")).rejects.toBeInstanceOf(GitHubError);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toContain("connector-gateway.lovable.dev/github/");
  });
});

// GitHub's isolated storage branch is the persistent store, never the code branch.
import { Buffer } from "node:buffer";
import { ApiError } from "./void.shared";

export const STORAGE_REPO = "baniarcalboy-ship-it/pastevoid";
export const STORAGE_BRANCH = "storage";
export function githubStorageActive() {
  return process.env["GITHUB_STORAGE_ACTIVE"] === "1";
}

export async function githubRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  raw = false,
): Promise<T | null> {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const key = process.env["GITHUB_API_KEY"];
  if (!gatewayKey || !key) throw new Error("GitHub storage credentials missing");
  const base = (
    process.env["CONNECTOR_GATEWAY_BASE_URL"] || "https://connector-gateway.lovable.dev"
  ).replace(/\/$/, "");
  const response = await fetch(`${base}/github/repos/${STORAGE_REPO}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": key,
      Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 404 && method === "GET") return null;
  if (!response.ok) {
    const detail = await response.text();
    console.error(`GitHub storage [${response.status}]: ${detail}`);
    throw new GitHubError(response.status, detail);
  }
  return (raw ? new Uint8Array(await response.arrayBuffer()) : await response.json()) as T;
}
export class GitHubError extends ApiError {
  constructor(
    public providerStatus: number,
    detail: string,
  ) {
    super(503, `GitHub storage [${providerStatus}]: ${detail}`);
  }
}
export interface FileChange {
  path: string;
  content?: string;
  sha?: string;
}
export async function readBytes(path: string, ref = STORAGE_BRANCH) {
  return githubRequest<Uint8Array>(
    `contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`,
    "GET",
    undefined,
    true,
  );
}
export async function readRecord<T>(path: string, ref = STORAGE_BRANCH): Promise<T | null> {
  const bytes = await readBytes(path, ref);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as T) : null;
}
export async function binaryChange(path: string, bytes: Uint8Array): Promise<FileChange> {
  const blob = await githubRequest<{ sha: string }>("git/blobs", "POST", {
    content: Buffer.from(bytes).toString("base64"),
    encoding: "base64",
  });
  if (!blob) throw new Error("GitHub did not create a blob");
  return { path, sha: blob.sha };
}
export function jsonChange(path: string, value: unknown): FileChange {
  return { path, content: JSON.stringify(value) };
}
export interface Snapshot {
  ref: string;
  tree: string;
}
export async function snapshot(): Promise<Snapshot> {
  const head = await githubRequest<{ object: { sha: string } }>(`git/ref/heads/${STORAGE_BRANCH}`);
  if (!head) throw new Error("GitHub storage branch missing");
  const commit = await githubRequest<{ tree: { sha: string } }>(`git/commits/${head.object.sha}`);
  if (!commit) throw new Error("GitHub storage commit missing");
  return { ref: head.object.sha, tree: commit.tree.sha };
}
// No force update: two concurrent edits cannot overwrite each other's version history.
export async function transaction<T>(
  prepare: (state: Snapshot) => Promise<{ files: FileChange[]; value: T }>,
  message = "Update PasteVoid storage",
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = await snapshot();
    const { files, value } = await prepare(state);
    if (!files.length) return value;
    const tree = await githubRequest<{ sha: string }>("git/trees", "POST", {
      base_tree: state.tree,
      tree: files.map((f) => ({ ...f, mode: "100644", type: "blob" })),
    });
    if (!tree) throw new Error("GitHub storage tree missing");
    const commit = await githubRequest<{ sha: string }>("git/commits", "POST", {
      message,
      tree: tree.sha,
      parents: [state.ref],
    });
    if (!commit) throw new Error("GitHub storage commit missing");
    try {
      await githubRequest(`git/refs/heads/${STORAGE_BRANCH}`, "PATCH", {
        sha: commit.sha,
        force: false,
      });
      return value;
    } catch (error) {
      if (!(error instanceof GitHubError) || ![409, 422].includes(error.providerStatus))
        throw error;
      const latest = await snapshot();
      if (latest.ref === state.ref) throw error; // permissions/protection errors are not races
    }
  }
  throw new ApiError(503, "Storage changed concurrently; please try again");
}
async function encryptionKey() {
  const secret = process.env["GITHUB_STORAGE_ENCRYPTION_KEY"];
  if (!secret) throw new Error("GitHub storage encryption key missing");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}
// Protect edit-key hashes and any embedded credentials in publicly browsable paste files.
export async function seal(value: Uint8Array, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(context) },
    await encryptionKey(),
    value as BufferSource,
  );
  return `${Buffer.from(iv).toString("base64")}.${Buffer.from(data).toString("base64")}`;
}
export async function unseal(value: string, context: string): Promise<Uint8Array> {
  const [iv, data] = value.split(".");
  if (!iv || !data) throw new Error("Invalid encrypted record");
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: Buffer.from(iv, "base64"),
        additionalData: new TextEncoder().encode(context),
      },
      await encryptionKey(),
      Buffer.from(data, "base64"),
    ),
  );
}

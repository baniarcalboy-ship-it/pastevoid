// Server-only Cloudflare R2 object storage through the linked connector gateway.
// Raw bytes cross the gateway; no base64 or second copy is created in PasteVoid.

const DEFAULT_BUCKET = "pastevoid";
const DEFAULT_GATEWAY = "https://connector-gateway.lovable.dev";

interface R2Config {
  accountId: string;
  bucket: string;
  connectionKey: string;
  gatewayKey: string;
  gatewayUrl: string;
}

function config(): R2Config | null {
  const accountId = process.env["CLOUDFLARE_ACCOUNT_ID"]?.trim();
  const connectionKey = process.env["CLOUDFLARE_API_KEY"];
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  if (!accountId || !connectionKey || !gatewayKey) return null;
  return {
    accountId,
    bucket: process.env["CLOUDFLARE_R2_BUCKET"]?.trim() || DEFAULT_BUCKET,
    connectionKey,
    gatewayKey,
    gatewayUrl: (process.env["CONNECTOR_GATEWAY_BASE_URL"] || DEFAULT_GATEWAY).replace(/\/$/, ""),
  };
}

export function r2Configured(): boolean {
  return config() !== null;
}

export function r2ObjectUrl(settings: R2Config, path: string): string {
  const key = path.split("/").map(encodeURIComponent).join("/");
  return `${settings.gatewayUrl}/cloudflare/client/v4/accounts/${encodeURIComponent(settings.accountId)}/r2/buckets/${encodeURIComponent(settings.bucket)}/objects/${key}`;
}

async function r2Request(path: string, init: RequestInit): Promise<Response> {
  const settings = config();
  if (!settings) throw new Error("Cloudflare R2 is not configured");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${settings.gatewayKey}`);
  headers.set("X-Connection-Api-Key", settings.connectionKey);
  return fetch(r2ObjectUrl(settings, path), { ...init, headers });
}

async function providerError(response: Response): Promise<Error> {
  const body = await response.text();
  console.error(`Cloudflare R2 request failed [${response.status}]: ${body}`);
  return new Error(`Cloudflare R2 request failed [${response.status}]: ${body}`);
}

export async function uploadR2Object(path: string, bytes: Blob): Promise<void> {
  const response = await r2Request(path, {
    method: "PUT",
    headers: { "Content-Type": bytes.type || "application/octet-stream" },
    body: bytes,
  });
  if (!response.ok) throw await providerError(response);
  const result: unknown = await response.json().catch(() => null);
  if (result && typeof result === "object" && "success" in result && result.success === false) {
    const message =
      "errors" in result && Array.isArray(result.errors)
        ? JSON.stringify(result.errors)
        : "unknown provider error";
    console.error(`Cloudflare R2 upload failed: ${message}`);
    throw new Error(`Cloudflare R2 upload failed: ${message}`);
  }
}

export async function downloadR2Object(path: string): Promise<Blob | null> {
  const response = await r2Request(path, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) throw await providerError(response);
  return response.blob();
}

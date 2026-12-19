// Server-only D1 queries through the user's linked Cloudflare connection.
export interface D1Statement {
  sql: string;
  params?: string[];
}

export function d1Configured(): boolean {
  return Boolean(
    process.env["CLOUDFLARE_D1_DATABASE_ID"] &&
    process.env["CLOUDFLARE_ACCOUNT_ID"] &&
    process.env["CLOUDFLARE_API_KEY"] &&
    process.env["LOVABLE_API_KEY"],
  );
}

export async function d1Query<T>(statement: D1Statement): Promise<T[]> {
  if (!d1Configured()) throw new Error("Cloudflare D1 is not configured");
  const base = (
    process.env["CONNECTOR_GATEWAY_BASE_URL"] || "https://connector-gateway.lovable.dev"
  ).replace(/\/$/, "");
  const account = encodeURIComponent(process.env["CLOUDFLARE_ACCOUNT_ID"]!);
  const database = encodeURIComponent(process.env["CLOUDFLARE_D1_DATABASE_ID"]!);
  const response = await fetch(
    `${base}/cloudflare/client/v4/accounts/${account}/d1/database/${database}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
        "X-Connection-Api-Key": process.env["CLOUDFLARE_API_KEY"]!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(statement),
    },
  );
  if (!response.ok) {
    const body = await response.text();
    console.error(`Cloudflare D1 failed [${response.status}]: ${body}`);
    throw new Error(`Cloudflare D1 failed [${response.status}]: ${body}`);
  }
  const body = (await response.json()) as {
    success: boolean;
    errors?: { message: string }[];
    result?: { success: boolean; results?: T[]; error?: string }[];
  };
  if (!body.success || !body.result?.length || body.result.some((r) => !r.success)) {
    const detail = JSON.stringify(body.errors ?? body.result);
    console.error(`Cloudflare D1 query failed: ${detail}`);
    throw new Error(`Cloudflare D1 query failed: ${detail}`);
  }
  return body.result.flatMap((r) => r.results ?? []);
}

export const TOTAL_NUMBERS = 45;
export const HASH_KEY = "raceys-ball-draw:entries";
export const RESET_AT_KEY = "raceys-ball-draw:reset_at";

function getRedisConfig() {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    const err = new Error(
      "Redis store is not configured. Connect Upstash Redis / Vercel KV in Vercel Storage."
    );
    err.code = "NO_STORE";
    err.status = 503;
    throw err;
  }

  return { url: url.replace(/\/+$/, ""), token };
}

export async function redisCommand(command) {
  const { url, token } = getRedisConfig();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.error) {
    throw new Error(payload?.error || `Store request failed (${res.status})`);
  }

  return payload?.result;
}

export function sendJson(res, status, data) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json(data);
}

export async function parseJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      return JSON.parse(req.body);
    }
    if (typeof req.body === "object") {
      return req.body;
    }
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

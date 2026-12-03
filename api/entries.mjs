import { HASH_KEY, RESET_AT_KEY, redisCommand, sendJson } from "./_store.mjs";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const [raw, resetAt] = await Promise.all([
      redisCommand(["HGETALL", HASH_KEY]),
      redisCommand(["GET", RESET_AT_KEY]),
    ]);
    const entries = {};
    const pairs = [];

    if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i += 2) {
        pairs.push([raw[i], raw[i + 1]]);
      }
    } else if (raw && typeof raw === "object") {
      pairs.push(...Object.entries(raw));
    }

    for (const [num, value] of pairs) {
      try {
        const data = typeof value === "string" ? JSON.parse(value) : value;
        if (data && typeof data === "object") {
          entries[num] = {
            name: data.name || data.firstName,
            firstName: data.firstName,
            claimedAt: data.claimedAt,
          };
        }
      } catch {
        // Ignore malformed entries
      }
    }

    return sendJson(res, 200, {
      entries,
      resetAt: typeof resetAt === "string" ? resetAt : null,
    });
  } catch (err) {
    const status = err?.status || 500;
    return sendJson(res, status, {
      error: err?.message || "Failed to load entries",
      ...(err?.code ? { code: err.code } : {}),
    });
  }
}

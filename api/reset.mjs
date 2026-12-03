import { HASH_KEY, RESET_AT_KEY, redisCommand, sendJson } from "./_store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const resetAt = new Date().toISOString();
    await Promise.all([
      redisCommand(["DEL", HASH_KEY]),
      redisCommand(["SET", RESET_AT_KEY, resetAt]),
    ]);
    return sendJson(res, 200, { ok: true, resetAt });
  } catch (err) {
    const status = err?.status || 500;
    return sendJson(res, status, {
      error: err?.message || "Failed to reset board",
      ...(err?.code ? { code: err.code } : {}),
    });
  }
}

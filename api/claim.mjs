import {
  HASH_KEY,
  TOTAL_NUMBERS,
  parseJsonBody,
  redisCommand,
  sendJson,
} from "./_store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  let body;
  try {
    body = await parseJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid request body" });
  }

  const num = Number(body?.number);
  if (!Number.isInteger(num) || num < 1 || num > TOTAL_NUMBERS) {
    return sendJson(res, 400, { error: "Invalid ball number" });
  }

  const rawName = String(body?.name ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (rawName.length < 2 || rawName.length > 60) {
    return sendJson(res, 400, { error: "Please enter a valid name" });
  }

  const rawMobile = String(body?.mobile ?? "").trim();
  const digitCount = rawMobile.replace(/\D/g, "").length;
  if (
    !/^\+?[0-9 \-]{7,20}$/.test(rawMobile) ||
    digitCount < 7 ||
    digitCount > 15
  ) {
    return sendJson(res, 400, { error: "Please enter a valid mobile number" });
  }

  const firstName = rawName.split(" ")[0];
  const claimedAt = new Date().toISOString();

  try {
    const inserted = await redisCommand([
      "HSETNX",
      HASH_KEY,
      String(num),
      JSON.stringify({
        firstName,
        name: rawName,
        mobile: rawMobile,
        claimedAt,
      }),
    ]);

    if (inserted !== 1) {
      return sendJson(res, 409, { error: "Number already claimed" });
    }

    return sendJson(res, 200, { name: rawName, firstName, claimedAt });
  } catch (err) {
    const status = err?.status || 500;
    return sendJson(res, status, {
      error: err?.message || "Failed to claim number",
      ...(err?.code ? { code: err.code } : {}),
    });
  }
}

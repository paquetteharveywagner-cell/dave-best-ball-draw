import { TOTAL_NUMBERS, getBallStore, jsonResponse } from "./_store.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request body" }, 400);
  }

  const num = Number(body?.number);
  if (!Number.isInteger(num) || num < 1 || num > TOTAL_NUMBERS) {
    return jsonResponse({ error: "Invalid ball number" }, 400);
  }

  const rawName = String(body?.name ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (rawName.length < 2 || rawName.length > 60) {
    return jsonResponse({ error: "Please enter a valid name" }, 400);
  }

  const rawMobile = String(body?.mobile ?? "").trim();
  const digitCount = rawMobile.replace(/\D/g, "").length;
  if (
    !/^\+?[0-9 \-]{7,20}$/.test(rawMobile) ||
    digitCount < 7 ||
    digitCount > 15
  ) {
    return jsonResponse({ error: "Please enter a valid mobile number" }, 400);
  }

  const firstName = rawName.split(" ")[0];
  const claimedAt = new Date().toISOString();

  try {
    const store = getBallStore();
    const { modified } = await store.setJSON(
      `ball-${num}`,
      {
        firstName,
        name: rawName,
        mobile: rawMobile,
        claimedAt,
      },
      { onlyIfNew: true }
    );

    if (!modified) {
      return jsonResponse({ error: "Number already claimed" }, 409);
    }

    return jsonResponse({ name: rawName, firstName, claimedAt }, 200);
  } catch (err) {
    return jsonResponse(
      { error: err?.message || "Failed to claim number" },
      500
    );
  }
};

export const config = {
  path: "/api/claim",
};

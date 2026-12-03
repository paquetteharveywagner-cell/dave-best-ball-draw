import { getBallStore, jsonResponse } from "./_store.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const store = getBallStore();
    const resetAt = new Date().toISOString();
    const { blobs } = await store.list({ prefix: "ball-" });
    await Promise.all([
      ...blobs.map((blob) => store.delete(blob.key)),
      store.set("meta-reset-at", resetAt),
    ]);
    return jsonResponse({ ok: true, resetAt }, 200);
  } catch (err) {
    return jsonResponse(
      { error: err?.message || "Failed to reset board" },
      500
    );
  }
};

export const config = {
  path: "/api/reset",
};

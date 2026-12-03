import { getBallStore, jsonResponse } from "./_store.mjs";

export default async (req) => {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const store = getBallStore();
    const [{ blobs }, resetAt] = await Promise.all([
      store.list({ prefix: "ball-" }),
      store.get("meta-reset-at", { type: "text" }).catch(() => null),
    ]);
    const entries = {};

    await Promise.all(
      blobs.map(async (blob) => {
        const data = await store.get(blob.key, { type: "json" });
        if (!data || typeof data !== "object") return;
        const num = blob.key.slice("ball-".length);
        entries[num] = {
          name: data.name || data.firstName,
          firstName: data.firstName,
          claimedAt: data.claimedAt,
        };
      })
    );

    return jsonResponse(
      { entries, resetAt: typeof resetAt === "string" ? resetAt : null },
      200
    );
  } catch (err) {
    return jsonResponse(
      { error: err?.message || "Failed to load entries" },
      500
    );
  }
};

export const config = {
  path: "/api/entries",
};

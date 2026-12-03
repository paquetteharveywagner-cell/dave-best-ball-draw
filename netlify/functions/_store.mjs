import { getStore } from "@netlify/blobs";

export const TOTAL_NUMBERS = 45;
const STORE_NAME = "raceys-ball-draw";

export function getBallStore() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

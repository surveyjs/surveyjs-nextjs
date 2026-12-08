// Demo only: the two controls records-edit adds around its list. route() calls demoFailWrite(), and
// src/app/demo/orders/reset/route.ts calls resetOrders(). Delete this file (and those calls) when you copy an example
// into your app.
import { db } from "../db.ts";
import { httpError } from "../integration/http.ts";
import { seedOrders } from "../seed.ts";

/**
 * "Fail the next write" sends its next write with X-Demo-Fail, and this answers it with 503 before the handler runs,
 * so the page can show what a failed write does. Nothing is written. Reads, /api/orders/query and /count included,
 * are never failed.
 */
export function demoFailWrite(req: Request): Response | null {
  const path = new URL(req.url).pathname;
  const write = (req.method === "POST" && path === "/api/orders") || (["PATCH", "DELETE"].includes(req.method) && /^\/api\/orders\/[^/]+$/.test(path));
  if (!write || !req.headers.has("X-Demo-Fail")) return null;
  return Response.json({ error: "The demo failed this write on purpose" }, { status: 503 });
}

/**
 * POST /demo/orders/reset, records-edit's Start over: the seeded orders again (in demo mode, in the visitor's
 * sandbox). Same-origin only: the page's fetch sends Sec-Fetch-Site: same-origin, a cross-site form post doesn't.
 */
export function resetOrders(req: Request): Response {
  if (req.headers.get("Sec-Fetch-Site") !== "same-origin") throw httpError(403, "Start over works from this site's page only");
  seedOrders(db(req));
  return new Response(null, { status: 204 });
}

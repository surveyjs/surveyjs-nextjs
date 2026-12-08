// GET /api/orders: Load All Records into the Client (and records-edit's read). POST /api/orders: Add, Edit, and
// Delete Records. Route handlers, not Server Actions: the Filter Control sends one read per keystroke, and Next.js runs
// a client's Server Actions one at a time; Server Actions are for mutations.
import { methods, route } from "../../../server/integration/http.ts";
import { addOrder } from "../../../server/routes/records-edit.ts";
import { listOrders } from "../../../server/routes/records-load.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = methods({
  GET: route(listOrders),
  POST: route(addOrder),
});

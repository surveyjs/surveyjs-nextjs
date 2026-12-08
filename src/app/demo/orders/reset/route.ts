// Demo only: POST /demo/orders/reset, records-edit's Start over (src/server/demo/orders.ts)
import { methods, route } from "../../../../server/integration/http.ts";
import { resetOrders } from "../../../../server/demo/orders.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = methods({
  POST: route(resetOrders),
});

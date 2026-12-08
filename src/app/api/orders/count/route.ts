// POST /api/orders/count: the Filter Control's match count for Filter, Sort, and Paginate on the Server
import { methods, route } from "../../../../server/integration/http.ts";
import { queryErrors } from "../../../../server/integration/records.ts";
import { countOrders } from "../../../../server/routes/records-query.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = methods({
  POST: route(queryErrors(countOrders)),
});

// POST /api/orders/query: Filter, Sort, and Paginate on the Server. queryErrors() answers toSqlQuery's errors with 400.
import { methods, route } from "../../../../server/integration/http.ts";
import { queryErrors } from "../../../../server/integration/records.ts";
import { queryOrders } from "../../../../server/routes/records-query.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = methods({
  POST: route(queryErrors(queryOrders)),
});

// PATCH and DELETE /api/orders/:id: Add, Edit, and Delete Records
import { methods, route } from "../../../../server/integration/http.ts";
import { changeOrder, removeOrder } from "../../../../server/routes/records-edit.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = methods({
  PATCH: route(changeOrder),
  DELETE: route(removeOrder),
});

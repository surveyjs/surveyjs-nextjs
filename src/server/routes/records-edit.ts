// POST /api/orders, PATCH /api/orders/:id, DELETE /api/orders/:id
// The list reads with GET /api/orders (records-load.ts) and writes one record at a time here.
import { db } from "../db.ts";
import { httpError, readJson } from "../integration/http.ts";
import { insertOrder, orderValues, today, updateOrder } from "../integration/records.ts";

// #region sjs:records-edit.server
export async function addOrder(req: Request) {
  const values = orderValues(await readJson(req));
  const order = insertOrder(req, { ordered_on: today(), status: "new", ...values });
  // Return the saved order so that the matrix can use its assigned ID
  return Response.json(order, { status: 201 });
}

export async function changeOrder(req: Request, { id }: { id: string }) {
  const values = orderValues(await readJson(req), { update: true });
  // Update only the fields sent by the client
  if (updateOrder(req, id, values) === 0) throw httpError(404, "Unknown order");
  return new Response(null, { status: 204 });
}

export function removeOrder(req: Request, { id }: { id: string }) {
  const { changes } = db(req).prepare("DELETE FROM orders WHERE id = ?").run(id);
  if (changes === 0) throw httpError(404, "Unknown order");
  return new Response(null, { status: 204 });
}
// #endregion

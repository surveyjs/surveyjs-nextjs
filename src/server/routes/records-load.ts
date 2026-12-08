// GET /api/orders
import type { SQLOutputValue } from "node:sqlite";
import { db } from "../db.ts";
import { orderRecord } from "../integration/records.ts";

// #region sjs:records-load.server
// Return the full dataset for client-side filtering, sorting, and pagination
export function listOrders(req: Request) {
  const rows = db(req).prepare("SELECT * FROM orders ORDER BY id").all() as Record<string, SQLOutputValue>[];
  return Response.json(rows.map(orderRecord));
}
// #endregion

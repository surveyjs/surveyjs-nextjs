// POST /api/orders/query, POST /api/orders/count
import type { SQLOutputValue } from "node:sqlite";
import { toSqlQuery, type ISqlQueryOptions } from "survey-core/query";
import { db } from "../db.ts";
import { readJson } from "../integration/http.ts";
import { countRequest, nullsLast, orderRecord, readRequest } from "../integration/records.ts";

// #region sjs:records-query.server
// Map allowed filter and sort fields to database columns and types
const options: ISqlQueryOptions = {
  dialect: "sqlite",
  fields: { id: { type: "number" }, customer: {}, country: {}, product: {}, quantity: { type: "number" },
    amount: { type: "number" }, ordered_on: { type: "date" }, status: {}, priority: { type: "boolean" } },
  // Use the order ID to break ties so that the order stays consistent across pages
  defaultSort: [{ field: "id" }],
};

// Accept the filter tree in the POST body for a read-only query
export async function queryOrders(req: Request) {
  const { skip, take, filter, sort } = readRequest(await readJson(req));
  // Build the WHERE, ORDER BY and LIMIT clauses; every value goes into params
  const { where, orderBy, range, params } = toSqlQuery({ skip, take, filter, sort }, options);
  const matching = `FROM orders ${where && `WHERE ${where}`}`;
  const records = db(req).prepare(`SELECT * ${matching} ORDER BY ${nullsLast(orderBy)} ${range}`).all(...params);
  // Count all matching orders, not only the page
  const { total } = db(req).prepare(`SELECT COUNT(*) AS total ${matching}`).get(...params) as { total: number };
  return Response.json({ records: (records as Record<string, SQLOutputValue>[]).map(orderRecord), total });
}
// #endregion

// { filter } → { total }: the Filter Control's "Show N items", without reading the records
export async function countOrders(req: Request) {
  const { where, params } = toSqlQuery({ filter: countRequest(await readJson(req)) }, options);
  return Response.json(db(req).prepare(`SELECT COUNT(*) AS total FROM orders ${where && `WHERE ${where}`}`).get(...params));
}

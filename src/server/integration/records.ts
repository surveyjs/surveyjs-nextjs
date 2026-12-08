// Work with Records plumbing: the checked bodies of the records endpoints, what toSqlQuery's errors answer, NULLS
// LAST, and the orders table as the client reads and writes it. src/server/routes/records-*.ts show what the
// endpoints do.
import type { SQLInputValue, SQLOutputValue } from "node:sqlite";
import type { FilterTreeNode, ISortCriterion } from "survey-core";
import { db } from "../db.ts";
import { httpError, type Handler } from "./http.ts";

export const MAX_TAKE = 100;

/** An order as the client reads it. */
export type Order = {
  id: number; customer: string | null; country: string | null; product: string | null; quantity: number | null;
  amount: number | null; ordered_on: string | null; status: string | null; priority: boolean;
};

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** A JSON object with exactly these keys, or 400 "Expected { <keys> }". */
function exactKeys(body: unknown, keys: string[]): Record<string, unknown> {
  const names = isObject(body) ? Object.keys(body).sort() : [];
  if (!isObject(body) || names.join() !== [...keys].sort().join()) throw httpError(400, `Expected { ${keys.join(", ")} }`);
  return body;
}

/** null, or an object for toSqlQuery to check against the tree's schema. Text is refused: the wire format is the tree. */
function filterTree(filter: unknown): FilterTreeNode | null {
  if (filter !== null && !isObject(filter)) throw httpError(400, "The filter is not valid");
  return filter as FilterTreeNode | null;
}

/**
 * The body of POST /api/orders/query: exactly { skip, take, filter, sort }, with sort a list of { field, direction? }
 * (asc when it's missing or null) and take 1 to 100. Anything else answers 400 { error }. The fields themselves are
 * toSqlQuery's to check.
 */
export function readRequest(body: unknown): { skip: number; take: number; filter: FilterTreeNode | null; sort: ISortCriterion[] } {
  const { skip, take, filter, sort } = exactKeys(body, ["skip", "take", "filter", "sort"]);
  if (!Array.isArray(sort)) throw httpError(400, "Expected { skip, take, filter, sort }");
  if (!Number.isInteger(skip) || (skip as number) < 0 || !Number.isInteger(take) || (take as number) < 1 || (take as number) > MAX_TAKE) {
    throw httpError(400, `skip must be 0 or more and take 1 to ${MAX_TAKE}`);
  }
  for (const item of sort as unknown[]) {
    const extra = isObject(item) && Object.keys(item).some((key) => key !== "field" && key !== "direction");
    if (!isObject(item) || extra || typeof item.field !== "string" || !["asc", "desc"].includes((item.direction ?? "asc") as string)) {
      throw httpError(400, "Expected { skip, take, filter, sort }");
    }
  }
  return {
    skip: skip as number, take: take as number, filter: filterTree(filter),
    sort: (sort as { field: string; direction?: "asc" | "desc" | null }[]).map(({ field, direction }) => ({ field, direction: direction ?? "asc" })),
  };
}

/** The body of POST /api/orders/count: exactly { filter }. */
export const countRequest = (body: unknown) => filterTree(exactKeys(body, ["filter"]).filter);

/**
 * Wrap a query handler: toSqlQuery throws a plain Error, "Cannot build the query: …". A field outside the allowlist
 * answers 400 "Unknown field: <name>", anything else in the tree 400 "The filter is not valid". It matches on the
 * message: survey-core has no typed query error yet (a library request).
 */
export function queryErrors<P extends Record<string, string>>(handler: Handler<P>): Handler<P> {
  return async (req, params) => {
    try {
      return await handler(req, params);
    } catch (error) {
      const message = error instanceof Error && !("status" in error) ? error.message : "";
      if (!message.startsWith("Cannot build the query:")) throw error;
      const field = /^Cannot build the query: the field "(.*)" is not (?:in the field list|filterable|sortable)$/.exec(message)?.[1];
      throw httpError(400, field === undefined ? "The filter is not valid" : `Unknown field: ${field}`);
    }
  };
}

/**
 * toSqlQuery's ORDER BY with NULLS LAST after each direction: the list puts empty values last whichever way it sorts
 * (data-source-filter.ts), SQLite puts nulls first in an ascending sort. Drop this when survey-core/query adds it.
 */
export const nullsLast = (orderBy: string) => orderBy.replace(/\b(ASC|DESC)\b/g, "$1 NULLS LAST");

/** A row as the client reads it: priority is stored as 0 or 1 and read as true or false. */
export const orderRecord = (row: Record<string, SQLOutputValue>): Order => ({ ...row, priority: Boolean(row.priority) }) as Order;

/** The fields a client may write, and their types. "id" is the key: the database assigns it. */
type FieldType = "string" | "integer" | "number" | "date" | "boolean";
const WRITABLE: Record<string, FieldType> = { customer: "string", country: "string", product: "string", quantity: "integer",
  amount: "number", ordered_on: "date", status: "string", priority: "boolean" };
const TYPE_NAMES: Record<FieldType, string> = { string: "a text", integer: "a whole number", number: "a number",
  date: "a date (YYYY-MM-DD)", boolean: "true or false" };

const isDate = (value: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const IS_OF_TYPE: Record<FieldType, (value: unknown) => boolean> = {
  string: (value) => typeof value === "string",
  integer: (value) => Number.isInteger(value),
  number: (value) => typeof value === "number" && Number.isFinite(value),
  date: (value) => typeof value === "string" && isDate(value),
  boolean: (value) => typeof value === "boolean",
};

/** Checked values, ready for SQL: priority as 0 or 1. */
export type OrderValues = Record<string, SQLInputValue>;

/**
 * The fields of a write, checked: 422 { error } for a body that isn't an object, an unknown field or a value of the
 * wrong type. An id in the body is ignored on insert (the database assigns it) and refused on update (it can't
 * change). An update needs at least one field: the list sends the changed ones. priority comes back as 0 or 1.
 */
export function orderValues(body: unknown, { update = false } = {}): OrderValues {
  if (!isObject(body)) throw httpError(422, "Expected an order: a JSON object");
  const values: OrderValues = {};
  for (const [field, value] of Object.entries(body)) {
    if (field === "id") {
      if (update) throw httpError(422, "The id can't be changed");
      continue;
    }
    const type = Object.hasOwn(WRITABLE, field) ? WRITABLE[field] : null;
    if (type === null) throw httpError(422, `Unknown field: ${field}`);
    if (value !== null && !IS_OF_TYPE[type](value)) throw httpError(422, `${field} must be ${TYPE_NAMES[type]} or null`);
    values[field] = type === "boolean" ? (value ? 1 : 0) : (value as SQLInputValue);   // a cleared check box is false
  }
  if (update && Object.keys(values).length === 0) throw httpError(422, "Expected the changed fields");
  return values;
}

/** Today on the server, YYYY-MM-DD (UTC): a new order's default ordered_on. */
export const today = () => new Date().toISOString().slice(0, 10);

/** Insert checked values (orderValues) and return the stored order, with its id and what the database filled in. */
export function insertOrder(req: Request, values: OrderValues): Order {
  const columns = Object.keys(values);
  const sql = columns.length
    ? `INSERT INTO orders (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`
    : "INSERT INTO orders DEFAULT VALUES";
  const { lastInsertRowid } = db(req).prepare(sql).run(...Object.values(values));
  return orderRecord(db(req).prepare("SELECT * FROM orders WHERE id = ?").get(lastInsertRowid) as Record<string, SQLOutputValue>);
}

/** Update the checked fields of one order; returns how many rows changed (0: no such order). */
export function updateOrder(req: Request, id: string, values: OrderValues): number {
  const columns = Object.keys(values);
  const sql = `UPDATE orders SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`;
  return Number(db(req).prepare(sql).run(...Object.values(values), id).changes);
}

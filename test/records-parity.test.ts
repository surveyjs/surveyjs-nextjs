// POST /api/orders/query returns the records survey-core's own list returns when it filters and sorts the same orders
// itself: shared/seed/records-parity.json, written by shared/seed/records-parity.mjs. Each case runs twice: as the
// endpoint, with the tree the page sends, and through toSqlQuery directly, with the case's expression text.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, test } from "node:test";
import { toSqlQuery, type ISqlQueryOptions } from "survey-core/query";
import { startApp } from "./helpers.ts";

type Case = { name: string; filter: unknown; expression: string; sort: { field: string; direction?: "asc" | "desc" }[]; ids: number[] };
type Page = { records: { id: number }[]; total: number };

const app = await startApp();
after(() => app.stop());
const { nullsLast } = await import("../src/server/integration/records.ts");

const { cases }: { cases: Case[] } = JSON.parse(readFileSync(new URL("../shared/seed/records-parity.json", import.meta.url), "utf8"));

/** src/server/routes/records-query.ts's options */
const OPTIONS: ISqlQueryOptions = {
  dialect: "sqlite",
  fields: { id: { type: "number" }, customer: {}, country: {}, product: {}, quantity: { type: "number" },
    amount: { type: "number" }, ordered_on: { type: "date" }, status: {}, priority: { type: "boolean" } },
  defaultSort: [{ field: "id" }],
};

/**
 * The cases SQLite can't answer as the list does: [what differs, why]. Each still runs. "order": the same records in
 * another order. "records": other records. A case that starts to match fails, so it leaves this list. PHP also lists
 * "contains non-ASCII, lower case": src/server/db.ts registers a Unicode lower(), so it matches here.
 */
const DIFFERENCES: Record<string, ["order" | "records", string]> = {
  "anyof and not anyof": ["order", "Sorted by customer: SQLite compares code points, so names that start with Á, Å, É or Ø sort after Z. The list sorts with localeCompare(), which puts them among A, E and O."],
  "sort text with _ and -": ["order", "SQLite sorts '-' (U+002D) before '_' (U+005F). The list's localeCompare() puts '_' first: 'USB_C hub' before 'USB-C cable'."],
  "sort non-ASCII names": ["order", "SQLite compares code points, so names that start with Á, Å, É or Ø sort after Z. The list sorts with localeCompare(), which puts them among A, E and O."],
};

describe("records-query parity with the list", () => {
  async function endpoint(c: Case) {
    const ids: number[] = [];
    let total: number | null = null;
    for (let skip = 0; total === null || skip < total; skip += 100) {
      const r = await app.request("POST", "/api/orders/query", { json: { skip, take: 100, filter: c.filter, sort: c.sort } });
      assert.equal(r.status, 200, `${c.name}: ${r.text}`);
      const page = r.data as Page;
      total = page.total;
      ids.push(...page.records.map((o) => o.id));
    }
    return { ids, total };
  }

  function expression(c: Case) {
    const { where, orderBy, params } = toSqlQuery({ filter: c.expression, sort: c.sort }, OPTIONS);
    return app.db().prepare(`SELECT id FROM orders ${where && `WHERE ${where}`} ORDER BY ${nullsLast(orderBy)}`).all(...params).map((r) => r.id as number);
  }

  const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

  for (const c of cases) {
    test(c.name, async (t) => {
      const { ids, total } = await endpoint(c);
      assert.deepEqual(expression(c), ids, `${c.name}: the expression text and the tree give the same records`);
      const difference = DIFFERENCES[c.name];
      if (difference) {
        const [kind, why] = difference;
        assert.notDeepEqual(ids, c.ids, `${c.name} matches the list now: remove it from DIFFERENCES`);
        if (kind === "order") assert.deepEqual(sorted(ids), sorted(c.ids), `${c.name}: the same records in another order`);
        t.todo(why);
        return;
      }
      assert.equal(total, c.ids.length, `${c.name}: total`);
      assert.deepEqual(ids, c.ids, `${c.name}: ${c.expression}`);
    });
  }

  test("every case in DIFFERENCES is in the fixture", () => {
    for (const name of Object.keys(DIFFERENCES)) assert.ok(cases.some((c) => c.name === name), name);
  });
});

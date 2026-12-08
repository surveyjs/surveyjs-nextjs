// Work with Records: GET /api/orders, POST /api/orders/query and /count, the writes of records-edit, and the demo's
// X-Demo-Fail and Start over, through the route handlers. The sandboxes are in records-demo-mode.test.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, test } from "node:test";
import { startApp, type TestResponse } from "./helpers.ts";

type Order = { id: number; [field: string]: unknown };
type Page = { records: Order[]; total: number };

const app = await startApp();
after(() => app.stop());
const { today } = await import("../src/server/integration/records.ts");

const SEEDED: Order[] = JSON.parse(readFileSync(new URL("../shared/seed/orders.json", import.meta.url), "utf8"));
const READ = { skip: 0, take: 10, filter: null, sort: [] };
const SAME_ORIGIN = { "Sec-Fetch-Site": "same-origin" };

describe("records", () => {
  const orders = async () => (await app.request("GET", "/api/orders")).data as Order[];
  const query = async (body: unknown, headers?: Record<string, string>) => {
    const r = await app.request("POST", "/api/orders/query", { json: body, headers });
    return { ...r, data: r.data as Page };
  };
  const reset = () => app.request("POST", "/demo/orders/reset", { headers: SAME_ORIGIN });
  const expectError = (r: TestResponse, status: number, error: string, label: string) => {
    assert.equal(r.status, status, `${label}: ${r.text}`);
    assert.deepEqual(r.data, { error }, label);
  };

  // records-load

  test("GET /api/orders returns every order in key order, as seeded", async () => {
    const r = await app.request("GET", "/api/orders");
    assert.equal(r.status, 200);
    assert.equal((r.data as Order[]).length, 240);
    assert.deepEqual(r.data, SEEDED);   // the same values and types: priority is true or false, amount a number
  });

  // records-query

  test("a query returns one page and the total", async () => {
    const r = await query({ skip: 10, take: 10, filter: null, sort: [] });
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 240);
    assert.deepEqual(r.data.records.map((o) => o.id), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    assert.deepEqual(r.data.records[0], SEEDED[10]);
  });

  test("a query filters with a tree and sorts with the key last", async () => {
    const filter = { and: [{ field: "country", op: "equal", value: "germany" }, { field: "priority", op: "equal", value: true }] };
    const r = await query({ ...READ, take: 100, filter, sort: [{ field: "amount", direction: "desc" }] });
    const expected = SEEDED.filter((o) => o.country === "Germany" && o.priority)
      .sort((a, b) => (b.amount as number) - (a.amount as number) || a.id - b.id).map((o) => o.id);
    assert.ok(expected.length > 0);
    assert.deepEqual(r.data.records.map((o) => o.id), expected);
    assert.equal(r.data.total, expected.length);
  });

  test("a quote in a value is a value", async () => {
    const r = await query({ ...READ, take: 100, filter: { field: "customer", op: "contains", value: "O'Brien" } });
    const expected = SEEDED.filter((o) => o.customer === "Liam O'Brien").length;
    assert.ok(expected > 0);
    assert.equal(r.data.total, expected);
    assert.deepEqual([...new Set(r.data.records.map((o) => o.customer))], ["Liam O'Brien"]);
  });

  test("empty values sort last in both directions", async () => {
    for (const direction of ["asc", "desc"]) {
      const { data } = await query({ ...READ, take: 100, skip: 200, sort: [{ field: "status", direction }] });
      assert.equal(data.records.at(-1)!.status, null, direction);
    }
  });

  test("/count returns the total a filter matches", async () => {
    const expected = SEEDED.filter((o) => o.status === null).length;
    const r = await app.request("POST", "/api/orders/count", { json: { filter: { field: "status", op: "empty" } } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { total: expected });
    assert.deepEqual((await app.request("POST", "/api/orders/count", { json: { filter: null } })).data, { total: 240 });
  });

  const SHAPE = "Expected { skip, take, filter, sort }";
  const RANGE = "skip must be 0 or more and take 1 to 100";
  const FILTER = "The filter is not valid";
  const BAD_READS: Record<string, [unknown, string]> = {
    "not an object": [[1, 2], SHAPE],
    "a missing key": [{ skip: 0, take: 10, filter: null }, SHAPE],
    "an extra key": [{ ...READ, search: "x" }, SHAPE],
    "sort is not a list": [{ ...READ, sort: "amount" }, SHAPE],
    "a sort item without a field": [{ ...READ, sort: [{ direction: "asc" }] }, SHAPE],
    "a sort direction": [{ ...READ, sort: [{ field: "amount", direction: "up" }] }, SHAPE],
    "skip below 0": [{ ...READ, skip: -1 }, RANGE],
    "take 0": [{ ...READ, take: 0 }, RANGE],
    "take over 100": [{ ...READ, take: 101 }, RANGE],
    "take as text": [{ ...READ, take: "10" }, RANGE],
    "an unknown operator": [{ ...READ, filter: { field: "amount", op: "like", value: 1 } }, FILTER],
    "expression text": [{ ...READ, filter: "{amount} > 1" }, FILTER],
    "a value of the wrong type": [{ ...READ, filter: { field: "amount", op: "greater", value: "a lot" } }, FILTER],
    "a date that isn't one": [{ ...READ, filter: { field: "ordered_on", op: "greater", value: "nope" } }, FILTER],
    "an unknown filter field": [{ ...READ, filter: { field: "secret", op: "equal", value: 1 } }, "Unknown field: secret"],
    "an unknown sort field": [{ ...READ, sort: [{ field: "secret" }] }, "Unknown field: secret"],
  };
  for (const [label, [body, error]] of Object.entries(BAD_READS)) {
    test(`a query refuses a body it doesn't expect: ${label}`, async () => expectError(await query(body), 400, error, label));
  }

  test("/count refuses a body it doesn't expect", async () => {
    const count = (body: unknown) => app.request("POST", "/api/orders/count", { json: body });
    expectError(await count(READ), 400, "Expected { filter }", "the query's body");
    expectError(await count({ filter: { field: "secret", op: "empty" } }), 400, "Unknown field: secret", "an unknown field");
    expectError(await count({ filter: { nope: [] } }), 400, FILTER, "not a tree");
    expectError(await count({ filter: "{status} empty" }), 400, FILTER, "expression text");
  });

  test("toSqlQuery's errors: a field outside the list and every other refusal", async () => {
    // The mapping matches toSqlQuery's messages; if survey-core rewords them, these rows fail first
    expectError(await query({ ...READ, filter: { field: "id", op: "equal", value: "seven" } }), 400, FILTER, "not a number");
    expectError(await query({ ...READ, filter: { field: "priority", op: "equal", value: "maybe" } }), 400, FILTER, "not a boolean");
    expectError(await query({ ...READ, filter: { and: [] } }), 400, FILTER, "an empty group");
    expectError(await query({ ...READ, filter: { or: [{ field: "status", op: "empty" }] } }), 400, FILTER, "a group of one");
    expectError(await query({ ...READ, filter: [] }), 400, FILTER, "a list");
    expectError(await query({ ...READ, filter: { or: [{ field: "status", op: "empty" }, { not: { field: "nope", op: "empty" } }] } }), 400, "Unknown field: nope", "a nested field");
  });

  // records-edit

  test("insert, then update: the database assigns the id, the defaults fill the rest", async () => {
    const r = await app.request("POST", "/api/orders", { json: { id: 7, customer: "Zoë Laurent", amount: 12.5 } });
    assert.equal(r.status, 201);
    const order = r.data as Order;
    assert.equal(order.id, 241);   // the id in the body is ignored
    assert.deepEqual(order, { id: 241, customer: "Zoë Laurent", country: null, product: null, quantity: null, amount: 12.5,
      ordered_on: today(), status: "new", priority: false });

    assert.equal((await app.request("PATCH", "/api/orders/241", { json: { quantity: 3, priority: true } })).status, 204);
    const all = await orders();
    assert.deepEqual(all.find((o) => o.id === 241), { ...order, quantity: 3, priority: true });
    assert.deepEqual(all.find((o) => o.id === 7), SEEDED[6]);   // order 7 didn't change
    assert.equal((await reset()).status, 204);
  });

  test("{} inserts an order of defaults; a null priority is stored as false", async () => {
    const empty = await app.request("POST", "/api/orders", { json: {} });
    assert.equal(empty.status, 201);
    assert.equal((empty.data as Order).status, "new");
    assert.equal((empty.data as Order).priority, false);
    const nullPriority = await app.request("POST", "/api/orders", { json: { priority: null } });
    assert.equal((nullPriority.data as Order).priority, false);
    assert.equal((await reset()).status, 204);
  });

  test("an update changes only the fields it receives", async () => {
    assert.equal((await app.request("PATCH", "/api/orders/1", { json: { status: null } })).status, 204);
    assert.deepEqual((await orders()).find((o) => o.id === 1), { ...SEEDED[0], status: null });
    await reset();
  });

  test("delete removes one order", async () => {
    assert.equal((await app.request("DELETE", "/api/orders/5")).status, 204);
    const all = await orders();
    assert.equal(all.length, 239);
    assert.equal(all.some((o) => o.id === 5), false);
    await reset();
  });

  test("an unknown order is 404", async () => {
    expectError(await app.request("PATCH", "/api/orders/999", { json: { quantity: 1 } }), 404, "Unknown order", "PATCH 999");
    expectError(await app.request("DELETE", "/api/orders/999"), 404, "Unknown order", "DELETE 999");
    expectError(await app.request("DELETE", "/api/orders/abc"), 404, "Unknown order", "DELETE abc");
  });

  const BAD_WRITES: Record<string, [string, string, unknown, string]> = {
    "insert: not an object": ["POST", "/api/orders", [1, 2], "Expected an order: a JSON object"],
    "insert: an unknown field": ["POST", "/api/orders", { discount: 5 }, "Unknown field: discount"],
    "insert: a number as text": ["POST", "/api/orders", { quantity: "3" }, "quantity must be a whole number or null"],
    "insert: a fraction for a whole number": ["POST", "/api/orders", { quantity: 1.5 }, "quantity must be a whole number or null"],
    "insert: a text as a number": ["POST", "/api/orders", { amount: "ten" }, "amount must be a number or null"],
    "insert: a date": ["POST", "/api/orders", { ordered_on: "02.12.2026" }, "ordered_on must be a date (YYYY-MM-DD) or null"],
    "insert: a day that doesn't exist": ["POST", "/api/orders", { ordered_on: "2026-02-30" }, "ordered_on must be a date (YYYY-MM-DD) or null"],
    "insert: a boolean": ["POST", "/api/orders", { priority: "yes" }, "priority must be true or false or null"],
    "insert: a text": ["POST", "/api/orders", { customer: { first: "Ann" } }, "customer must be a text or null"],
    "insert: __proto__ is a field name": ["POST", "/api/orders", JSON.parse('{"__proto__": 1}'), "Unknown field: __proto__"],
    "update: an id in the body": ["PATCH", "/api/orders/1", { id: 2, quantity: 1 }, "The id can't be changed"],
    "update: no fields": ["PATCH", "/api/orders/1", {}, "Expected the changed fields"],
    "update: an unknown field": ["PATCH", "/api/orders/1", { discount: 5 }, "Unknown field: discount"],
    "update: a wrong type": ["PATCH", "/api/orders/1", { amount: "12" }, "amount must be a number or null"],
  };
  for (const [label, [method, path, body, error]] of Object.entries(BAD_WRITES)) {
    test(`a write that isn't an order is 422, nothing changed: ${label}`, async () => {
      expectError(await app.request(method, path, { json: body }), 422, error, label);
      assert.deepEqual(await orders(), SEEDED);
    });
  }

  // Demo only

  test("X-Demo-Fail fails a write with 503 and never a read", async () => {
    const fail = { "X-Demo-Fail": "1" };
    const failed = "The demo failed this write on purpose";
    expectError(await app.request("PATCH", "/api/orders/1", { json: { quantity: 1 }, headers: fail }), 503, failed, "PATCH");
    expectError(await app.request("POST", "/api/orders", { json: {}, headers: fail }), 503, failed, "POST");
    expectError(await app.request("DELETE", "/api/orders/1", { headers: fail }), 503, failed, "DELETE");
    assert.equal((await app.request("GET", "/api/orders", { headers: fail })).status, 200);
    assert.equal((await query(READ, fail)).status, 200);
    assert.equal((await app.request("POST", "/api/orders/count", { json: { filter: null }, headers: fail })).status, 200);
    assert.deepEqual(await orders(), SEEDED);
  });

  test("Start over restores the seeded orders, same-origin only; an id is never used twice", async () => {
    assert.equal((await app.request("PATCH", "/api/orders/1", { json: { quantity: 99 } })).status, 204);
    assert.equal((await app.request("DELETE", "/api/orders/2")).status, 204);
    const added = await app.request("POST", "/api/orders", { json: {} });

    for (const site of ["cross-site", "same-site", "none"]) {
      assert.equal((await app.request("POST", "/demo/orders/reset", { headers: { "Sec-Fetch-Site": site } })).status, 403, site);
    }
    assert.equal((await app.request("POST", "/demo/orders/reset")).status, 403, "no Sec-Fetch-Site");
    assert.equal((await orders()).find((o) => o.id === 1)!.quantity, 99, "a refused reset changes nothing");

    assert.equal((await reset()).status, 204);
    assert.deepEqual(await orders(), SEEDED);
    const next = await app.request("POST", "/api/orders", { json: {} });
    assert.ok((next.data as Order).id > (added.data as Order).id, "AUTOINCREMENT: an id is never used twice, even after a reset");
    await reset();
  });

  test("the Data panel counts the orders and lists what records-edit changed", async () => {
    assert.deepEqual((await app.request("GET", "/demo/stored/records-load")).data, { orders: "240 rows" });
    assert.deepEqual((await app.request("GET", "/demo/stored/records-query")).data, { orders: "240 rows" });
    await app.request("PATCH", "/api/orders/3", { json: { quantity: 1, status: "cancelled" } });
    await app.request("DELETE", "/api/orders/4");
    const added = (await app.request("POST", "/api/orders", { json: { customer: "Ann" } })).data;
    const stored = (await app.request("GET", "/demo/stored/records-edit")).data as { orders: string; added: Order[]; changed: Order[]; removed: number[] };
    assert.equal(stored.orders, "240 rows");
    assert.deepEqual(stored.added, [added]);
    assert.deepEqual(stored.changed, [{ changed: ["quantity", "status"], ...SEEDED[2], quantity: 1, status: "cancelled" }]);
    assert.deepEqual(Object.keys(stored.changed[0])[0], "changed");
    assert.deepEqual(stored.removed, [4]);
    await reset();
  });
});


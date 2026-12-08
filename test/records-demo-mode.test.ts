// Demo only: on the demo, each visitor writes to their own copy of the seeded database (src/server/demo/sandbox.ts),
// so one visitor's added, changed and removed orders never reach another. The demo_sid cookie picks the copy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, test } from "node:test";
import { startApp, type RequestOptions } from "./helpers.ts";

type Order = { id: number; [field: string]: unknown };

const demo = await startApp({ DEMO_MODE: "true" });
after(() => demo.stop());

const SEEDED: Order[] = JSON.parse(readFileSync(new URL("../shared/seed/orders.json", import.meta.url), "utf8"));
const SAME_ORIGIN = { "Sec-Fetch-Site": "same-origin" };

describe("records in demo mode", () => {
  const as = (sid: string) => (method: string, path: string, options?: RequestOptions) => {
    demo.jar.sid = sid;
    return demo.request(method, path, options);
  };

  test("one visitor's writes don't show for another, and the seed keeps 240 rows", async () => {
    const ann = as("a".repeat(32));
    const ben = as("b".repeat(32));
    assert.equal((await ann("PATCH", "/api/orders/1", { json: { quantity: 99 } })).status, 204);
    assert.equal((await ann("DELETE", "/api/orders/2")).status, 204);
    assert.equal((await ann("POST", "/api/orders", { json: { customer: "Ann" } })).status, 201);

    const annOrders = (await ann("GET", "/api/orders")).data as Order[];
    const benOrders = (await ben("GET", "/api/orders")).data as Order[];
    assert.deepEqual([annOrders.find((o) => o.id === 1)!.quantity, annOrders.find((o) => o.id === 2), annOrders.at(-1)!.id], [99, undefined, 241]);
    assert.deepEqual(benOrders, SEEDED);
    assert.equal(demo.db().prepare("SELECT COUNT(*) AS n FROM orders").get()!.n, 240);   // the seed itself doesn't change
  });

  test("a sandbox made before the orders table existed is replaced with a fresh copy", async () => {
    const cy = as("c".repeat(32));
    assert.equal(((await cy("GET", "/api/orders")).data as Order[]).length, 240);
    demo.sandboxDb().exec("DROP TABLE orders");   // as a copy from before r24
    const r = await cy("GET", "/api/orders");
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, SEEDED);
  });

  test("Start over reseeds the visitor's own copy", async () => {
    const dee = as("d".repeat(32));
    const eve = as("e".repeat(32));
    await eve("DELETE", "/api/orders/9");
    await dee("DELETE", "/api/orders/9");
    assert.equal((await dee("POST", "/demo/orders/reset", { headers: SAME_ORIGIN })).status, 204);
    assert.equal(((await dee("GET", "/api/orders")).data as Order[]).length, 240);
    assert.equal(((await eve("GET", "/api/orders")).data as Order[]).length, 239);
  });
});

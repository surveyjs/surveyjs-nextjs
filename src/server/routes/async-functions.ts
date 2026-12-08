// GET /api/customers/exists, GET /api/shipping
import { db } from "../db.ts";
import { query } from "../integration/http.ts";

// #region sjs:async-functions.server
export function customerExists(req: Request) {
  const email = (query(req, "email") ?? "").trim().toLowerCase();
  const customer = db(req).prepare("SELECT email FROM customers WHERE email = ?").get(email);

  return Response.json({ exists: customer !== undefined });
}

export function shippingPrice(req: Request) {
  const postcode = (query(req, "postcode") ?? "").replaceAll(" ", "").toUpperCase();
  // Require a complete postcode in the supported German or UK format
  if (!/^(\d{5}|[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2})$/.test(postcode)) return Response.json({ price: null });
  // Choose the most specific rate using the longest matching prefix
  const rate = db(req).prepare(`SELECT price FROM shipping_rates WHERE substr(?, 1, length(postcode_prefix)) = postcode_prefix
    ORDER BY length(postcode_prefix) DESC LIMIT 1`).get(postcode) as { price: number } | undefined;

  return Response.json({ price: rate?.price ?? null });
}
// #endregion

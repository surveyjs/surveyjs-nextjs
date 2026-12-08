// POST /api/claims
import { db, transaction } from "../db.ts";
import { httpError, readJson } from "../integration/http.ts";
import { insertResponse } from "../integration/stored-json.ts";

type Envelope = { data?: { customer_email?: string; amount?: number } | null; definitionVersion?: string };

// #region sjs:relational-storage.server
export async function saveClaim(req: Request) {
  // Decode the raw body so that empty JSON objects stay objects (readJson() in integration/http.ts)
  const { data, definitionVersion } = ((await readJson(req)) ?? {}) as Envelope;
  if (data == null || definitionVersion == null) throw httpError(400, "Expected { data, definitionVersion }");

  // Save the full response and its queryable columns in one transaction
  const id = transaction(db(req), () => {
    const responseId = insertResponse(req, "claim", data, definitionVersion);
    db(req).prepare("INSERT INTO claims (response_id, customer_email, amount) VALUES (?, ?, ?)")
      .run(responseId, data.customer_email ?? null, data.amount ?? null);
    return responseId;
  });
  return Response.json({ id }, { status: 201 });
}
// #endregion


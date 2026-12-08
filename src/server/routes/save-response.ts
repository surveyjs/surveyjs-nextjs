// POST /api/responses
import { httpError, readJson } from "../integration/http.ts";
import { insertResponse } from "../integration/stored-json.ts";

type Envelope = { formId?: string; data?: unknown };

// #region sjs:save-response.server
export async function saveResponse(req: Request) {
  // Decode the raw body so that empty JSON objects stay objects (readJson() in integration/http.ts)
  const { formId, data } = ((await readJson(req)) ?? {}) as Envelope;
  if (formId == null || data == null) throw httpError(400, "Expected { formId, data }");

  const id = insertResponse(req, formId, data);
  return Response.json({ id }, { status: 201 });
}
// #endregion

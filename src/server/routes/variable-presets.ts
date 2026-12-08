// GET|PUT /api/variable-presets/:formId
import { can, currentUser } from "../auth.ts";
import { db } from "../db.ts";
import { httpError, readJson } from "../integration/http.ts";

// #region sjs:variable-presets.server
export function loadPresets(req: Request, { formId }: { formId: string }) {
  const row = db(req).prepare("SELECT json FROM variable_presets WHERE key = ?").get(formId) as { json: string } | undefined;

  return new Response(row?.json ?? "[]", { headers: { "Content-Type": "application/json" } });
}

export async function savePresets(req: Request, { formId }: { formId: string }) {
  const denied = can(currentUser(req), "edit-forms");
  if (denied) throw httpError(403, denied);
  // Decode the raw body so that empty JSON objects stay objects (readJson() in integration/http.ts)
  const presets = await readJson(req);
  if (presets === undefined) throw httpError(400, "Expected a list of presets");
  db(req).prepare("INSERT INTO variable_presets (key, json) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET json = excluded.json")
    .run(formId, JSON.stringify(presets));

  return new Response(null, { status: 204 });
}
// #endregion

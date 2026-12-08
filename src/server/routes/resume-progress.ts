// GET|PUT|DELETE /api/progress/:formId
import { currentUser } from "../auth.ts";
import { db } from "../db.ts";
import { httpError, readJson } from "../integration/http.ts";

// #region sjs:resume-progress.server
// Return JSON null when the user has no saved progress for this form
export function loadProgress(req: Request, { formId }: { formId: string }) {
  const user = currentUser(req);
  if (!user) throw httpError(401, "Sign in to load progress");
  const row = db(req).prepare("SELECT json FROM progress WHERE key = ?").get(`${user.id}:${formId}`) as { json: string } | undefined;

  return new Response(row?.json ?? "null", { headers: { "Content-Type": "application/json" } });
}

// Keep a separate draft for each user and form
export async function saveProgress(req: Request, { formId }: { formId: string }) {
  const user = currentUser(req);
  if (!user) throw httpError(401, "Sign in to save progress");
  // Decode the raw body so that empty JSON objects stay objects (readJson() in integration/http.ts)
  const progress = await readJson(req);
  if (progress === undefined) throw httpError(400, "Expected { data, uiState }");
  db(req).prepare("INSERT INTO progress (key, json) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET json = excluded.json")
    .run(`${user.id}:${formId}`, JSON.stringify(progress));

  return new Response(null, { status: 204 });
}
// #endregion

// #region sjs:resume-progress.delete
export function clearProgress(req: Request, { formId }: { formId: string }) {
  const user = currentUser(req);
  if (!user) throw httpError(401, "Sign in to clear progress");
  db(req).prepare("DELETE FROM progress WHERE key = ?").run(`${user.id}:${formId}`);

  return new Response(null, { status: 204 });
}
// #endregion

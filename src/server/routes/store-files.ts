// POST /api/files, GET /api/files/:id
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canReadFile, currentUser } from "../auth.ts";
import { db, filesDir } from "../db.ts";
import { detectType } from "../integration/file-type.ts";
import { httpError, readFiles } from "../integration/http.ts";

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

/** The whole batch is read into memory and checked before a byte is written: 5 MB a file, 10 files at most. */
const uploads = (req: Request) => readFiles(req, "files[]", {
  maxFileSize: 5 * 1024 * 1024,
  maxFiles: 10,
  tooLarge: [422, "Each file must be 5 MB or less"],
  tooMany: [422, "Upload at most 10 files at a time"],
  wrongField: [422, 'Upload the files in a field named "files[]"'],
});

/** The bytes of a stored file, or null when they are gone from disk (never an error that shows the path). */
function readStored(req: Request, id: string) {
  try {
    return readFileSync(join(filesDir(req), id));
  } catch {
    return null;
  }
}

// #region sjs:store-files.server
export async function storeFiles(req: Request) {
  const files = await uploads(req);   // every file in the field "files[]", each checked against 5 MB
  if (files.length === 0) throw httpError(422, 'Upload one or more files in a field named "files[]"');
  // Check each type by its bytes, never by the client's Content-Type
  const types = files.map((file) => detectType(file.buffer));
  const refused = files.find((file, i) => !TYPES.includes(types[i] ?? ""));
  if (refused) throw httpError(422, `${refused.name} is not a PNG, JPEG, WebP, GIF or PDF file`);

  const ids = files.map((file, i) => {
    // Use a generated storage key and keep the original filename as metadata
    const id = randomUUID();
    writeFileSync(join(filesDir(req), id), file.buffer);
    db(req).prepare("INSERT INTO files (id, name, type) VALUES (?, ?, ?)").run(id, file.name, types[i]);
    return id;
  });
  // Return IDs in upload order so that each ID can be matched to its file
  return Response.json(ids);
}
// #endregion

// #region sjs:store-files.download
export function downloadFile(req: Request, { id }: { id: string }) {
  const file = db(req).prepare("SELECT id, name, type FROM files WHERE id = ?").get(id) as { id: string; name: string; type: string } | undefined;
  const bytes = file && canReadFile(currentUser(req), file) ? readStored(req, file.id) : null;
  // Use the same status for missing and inaccessible files to conceal their existence
  if (!file || !bytes) throw httpError(404, "Not found");

  // Sandbox the response to block scripts in uploaded documents
  return new Response(bytes, {
    headers: { "Content-Type": file.type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
  });
}
// #endregion

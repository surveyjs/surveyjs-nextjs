// Fill Forms Together: the relay behind CollaborationPlugin from survey-core/collaboration.
// Wire protocol: https://github.com/surveyjs/collaborative-form-filling (PROTOCOL.md).
// relay/index.ts routes /ws/rooms/:recordId here after its sign-in check; rooms live in relay/fill-room.ts.
import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { WebSocket } from "ws";
import type { User } from "../auth.ts";
import { insertResponse } from "../integration/stored-json.ts";
import { FillRoom, toValues, type FillSocket } from "./fill-room.ts";

type Message = { type?: unknown; key?: unknown; value?: unknown; state?: unknown; retain?: unknown; data?: unknown };
export type FillContext = { recordId: string; roomKey: string; user: User; database: DatabaseSync; name: string | null };

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw);   // objects stay objects: {} is relayed as {}
  } catch {
    return null;
  }
};
const send = (ws: WebSocket, message: unknown) => ws.send(JSON.stringify(message));
/** The display name from ?name=, trimmed to 32 characters, or the user's name. */
const displayName = (name: string | null, fallback: string) => [...(name ?? "").trim()].slice(0, 32).join("") || fallback;

/** The job sheet definition, and the saved answers when the record exists (otherwise a blank sheet). */
function seed(database: DatabaseSync, recordId: string): [unknown, object] {
  const form = database.prepare("SELECT json FROM forms WHERE key = 'job-sheet'").get() as { json: string } | undefined;
  const saved = database.prepare("SELECT data FROM responses WHERE form_id = 'job-sheet' AND id = ?").get(recordId) as { data: string } | undefined;
  return [form ? JSON.parse(form.json) : {}, saved ? JSON.parse(saved.data) : {}];
}

export function fillRelay() {
  // #region sjs:fill-together.server
  const rooms = new Map<string, FillRoom>();

  function connect(ws: FillSocket, { recordId, roomKey, user, database, name }: FillContext) {
    let room = rooms.get(roomKey);
    // Start each new room with the form schema and saved answers
    if (!room) rooms.set(roomKey, (room = new FillRoom(...seed(database, recordId))));
    room.cancelDrop();
    const client = { id: randomBytes(8).toString("hex"), name: displayName(name, user.name), slot: room.freeSlot() };
    ws.client = { ...client, state: null, roomKey, database };
    room.clients.add(ws);
    send(ws, {
      type: "init", clientId: client.id, name: client.name, colorIndex: FillRoom.colorIndex(client.slot), seed: room.seed,
      values: room.values, peers: room.roster(ws), sessionId: room.sessionId, responseId: room.responseId,
    });
  }

  function message(ws: FillSocket, raw: string) {
    const msg = parse(raw) as Message;
    const room = rooms.get(ws.client.roomKey);
    if (!room || !isObject(msg)) return;
    if (msg.type === "complete" && isObject(msg.data)) {
      complete(ws, room, msg.data);
    } else if (msg.type === "value" && typeof msg.key === "string" && room.responseId === null) {
      room.values[msg.key] = msg.value ?? null;
      room.broadcast(ws, { type: "value", from: ws.client.id, key: msg.key, value: msg.value ?? null });
    } else if (msg.type === "presence" && msg.state != null && raw.length <= 4096) {
      const retain = msg.retain !== false;
      if (retain) ws.client.state = msg.state;
      room.broadcast(ws, { type: "peer", retain, peer: FillRoom.peer(ws, msg.state) }, { droppable: !retain });
    }
  }

  function close(ws: FillSocket) {
    const room = rooms.get(ws.client?.roomKey);
    if (!room) return;
    room.clients.delete(ws);
    room.broadcast(ws, { type: "peer-left", clientId: ws.client.id });
    // Give participants a short window to reconnect before discarding the empty room
    if (room.clients.size === 0) room.dropAfter(2000, () => rooms.delete(ws.client.roomKey));
  }
  // #endregion

  // #region sjs:fill-together.complete
  // Save one response per room session and send its ID to every participant
  function complete(ws: FillSocket, room: FillRoom, data: Record<string, unknown>) {
    try {
      if (room.responseId === null) {
        room.responseId = insertResponse(ws.client.database, "job-sheet", data);
        room.values = toValues(data);
      }
      for (const client of room.clients) send(client, { type: "completed", id: room.responseId, data: room.values });
    } catch (error) {
      console.error("fill-together: couldn't save the job sheet", error);
      send(ws, { type: "save-error", error: "Couldn't save the job sheet. Please try again." });
    }
  }
  // #endregion

  /** Demo only: the room a socket is in, for the Data panel's snapshot. */
  const roomOf = (ws: FillSocket) => rooms.get(ws.client?.roomKey);

  return { connect, message, close, roomOf };
}

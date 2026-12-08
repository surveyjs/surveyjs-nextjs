"use client";
// Add, Edit, and Delete Records: the orders matrix writes each change to the server as it happens
// (shared/client/records-edit.js in React), and the demo's Fail the next write and Start over.
import { bindRetry, refreshAll, showDataError } from "@/demo/records";   // first: the requests log wraps fetch before the example runs
import { show } from "@/demo/host";
import "@/styles/form.css";
import { useMountTask } from "@/lib/use-mount-task";
import { useState } from "react";
import { Model, type IDataSource, type QuestionMatrixDynamicModel } from "survey-core";
import { Survey } from "survey-react-ui";

// #region sjs:records-edit.client
async function send(method: string, url: string, body?: Record<string, unknown>) {
  const init = { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) };
  const response = await fetch(url, init);
  const answer = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(answer?.error ?? `${method} ${url} answered ${response.status}`);
  return answer;
}

const source: IDataSource = {
  read: () => send("GET", "/api/orders"),
  // Use the order ID to identify records when updating or deleting them
  keyField: "id",
  insert: (record) => send("POST", "/api/orders", record),
  // Send only changed fields and use null for cleared values
  update: (id, record, changedFields) =>
    send("PATCH", `/api/orders/${id}`, Object.fromEntries(changedFields.map((field) => [field, record[field] ?? null]))),
  remove: (id) => send("DELETE", `/api/orders/${id}`)
};

function createSurvey(definition: Record<string, unknown>) {
  const survey = new Model(definition);
  survey.onDataSourceError.add((_, options) => showDataError(options));
  return survey;
}
// #endregion

export default function RecordsEdit({ definition }: { definition: Record<string, unknown> }) {
  const [survey] = useState(() => createSurvey(definition));   // one model per mount, never per render
  useMountTask(() => {
    // Connect the source in the browser; the server renders the matrix without records
    (survey.getQuestionByName("orders") as QuestionMatrixDynamicModel).dataSource = source;
    return demo(survey);
  });
  return <Survey model={survey} />;
}

/** Demo only: Retry after a failed read (src/demo/records.ts), Fail the next write and Start over. */
function demo(survey: Model) {
  const unbind = bindRetry(survey);

  // "Fail the next write" sends the next POST, PATCH or DELETE with X-Demo-Fail, which the demo server answers with
  // 503 (demoFailWrite() in src/server/demo/orders.ts). The source above doesn't change.
  const failNextWrite = document.getElementById("fail-next-write") as HTMLInputElement | null;
  const fetchAndLog = window.fetch;
  window.fetch = (input, init = {}) => {
    if (failNextWrite?.checked && ["POST", "PATCH", "DELETE"].includes(init.method ?? "") && String(input).startsWith("/api/orders")) {
      failNextWrite.checked = false;
      init = { ...init, headers: { ...(init.headers as Record<string, string>), "X-Demo-Fail": "1" } };
    }
    return fetchAndLog(input, init);
  };

  // Start over puts the seeded orders back on the server, then reads them again
  const startOver = document.getElementById("start-over") as HTMLButtonElement | null;
  const restart = async () => {
    if (!startOver) return;
    startOver.disabled = true;
    try {
      const response = await fetch("/demo/orders/reset", { method: "POST" });
      if (!response.ok) throw new Error(`the server answered ${response.status}`);
      show("records-status", "");
      await refreshAll(survey);
    } catch (error) {
      show("records-status", `Couldn't start over: ${(error as Error).message}. Press Start over to try again.`);
    } finally {
      startOver.disabled = false;
    }
  };
  startOver?.addEventListener("click", restart);

  return () => {
    unbind();
    window.fetch = fetchAndLog;
    startOver?.removeEventListener("click", restart);
  };
}

// Demo only: what the Work with Records pages show around the records (shared/client/records-demo.js in TypeScript).
// When a read or a write fails, the survey keeps the records it shows and does nothing else
// (survey.onDataSourceError): the page says what failed in [data-show="records-status"], and a failed read offers
// Retry (#retry-load), which reads the source again.
import type { Model, QuestionMatrixDynamicModel } from "survey-core";
import { note, onRequest, show } from "./host";

const WHAT: Record<string, string> = { read: "load the orders", insert: "add the order", update: "save your change", remove: "delete the order" };

/** Say what failed, in plain words. */
export function showDataError({ operation, error }: { operation: string; error: unknown }) {
  const message = `Couldn't ${WHAT[operation] ?? operation}: ${(error as Error | undefined)?.message ?? error}`;
  const kept = operation === "read" ? "" : " Your change stays on screen, but the server doesn't have it.";
  show("records-status", kept ? message.replace(/[.!?]?$/, ".") + kept : message);
  note(message, "error");
  const retry = document.getElementById("retry-load");
  if (retry && operation === "read") retry.hidden = false;
}

/** Read the source again in every question that shows it, each with its own page, filter and sort. */
export function refreshAll(survey: Model) {
  const sourced = survey.getAllQuestions().filter((question) => (question as QuestionMatrixDynamicModel).dataSource);
  return Promise.all(sourced.map((question) => (question as QuestionMatrixDynamicModel).refreshDataSource()));
}

/** Retry reads the source again, and the next request of the page that succeeds clears the message. Returns the cleanup. */
export function bindRetry(survey: Model) {
  const retry = document.getElementById("retry-load");
  const again = () => {
    if (retry) retry.hidden = true;
    show("records-status", "");
    void refreshAll(survey);
  };
  retry?.addEventListener("click", again);
  const stopClearing = onRequest(({ url, status }) => {
    if (url.startsWith("/api/orders") && status >= 200 && status < 300) show("records-status", "");
  });
  return () => {
    retry?.removeEventListener("click", again);
    stopClearing();
  };
}

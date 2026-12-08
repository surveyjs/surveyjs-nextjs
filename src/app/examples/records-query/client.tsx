"use client";
// Filter, Sort, and Paginate on the Server: the orders matrix asks the server for one page of matching orders at a
// time (shared/client/records-query.js in React).
import { bindRetry, showDataError } from "@/demo/records";   // first: the requests log wraps fetch before the example runs
import "@/styles/form.css";
import { useMountTask } from "@/lib/use-mount-task";
import { useState } from "react";
import { Model, toFilterTree, type IDataSource, type QuestionMatrixDynamicModel } from "survey-core";
import { Survey } from "survey-react-ui";

// #region sjs:records-query.client
async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new Error(answer?.error ?? `POST ${url} answered ${response.status}`);
  return answer;
}

const source: IDataSource = {
  // Delegate pagination, sorting, and filtering to the server
  capabilities: { paging: true, sorting: true, filtering: true },
  // Convert the filter to a JSON tree so that the server can validate its conditions
  read: ({ skip, take, filter, sort }) =>
    post("/api/orders/query", { skip, take, filter: toFilterTree(filter), sort })
      .then(({ records, total }) => ({ records, total })),
  // Supply an optional match count for the Filter control's "Show N items" button
  count: (filter) => post("/api/orders/count", { filter: toFilterTree(filter) }).then(({ total }) => total)
};
// #endregion

export default function RecordsQuery({ definition }: { definition: Record<string, unknown> }) {
  const [survey] = useState(() => new Model(definition));   // one model per mount, never per render
  useMountTask(() => {
    // Connect the source in the browser; the server renders the matrix without records
    (survey.getQuestionByName("orders") as QuestionMatrixDynamicModel).dataSource = source;
    return demo(survey);
  });
  return <Survey model={survey} />;
}

/** Demo only: what failed, and Retry after a failed read (src/demo/records.ts). */
function demo(survey: Model) {
  const showError = (_: Model, options: { operation: string; error: unknown }) => showDataError(options);
  survey.onDataSourceError.add(showError);
  const unbind = bindRetry(survey);
  return () => {
    survey.onDataSourceError.remove(showError);
    unbind();
  };
}

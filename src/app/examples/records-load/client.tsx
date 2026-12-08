"use client";
// Load All Records into the Client: the orders matrix reads every order in one request, then filters, sorts and
// paginates them in the browser (shared/client/records-load.js in React).
import { bindRetry, showDataError } from "@/demo/records";   // first: the requests log wraps fetch before the example runs
import "@/styles/form.css";
import { useMountTask } from "@/lib/use-mount-task";
import { useState } from "react";
import { Model, type IDataSource, type QuestionMatrixDynamicModel } from "survey-core";
import { Survey } from "survey-react-ui";

// #region sjs:records-load.client
// Load all orders in one request so that the matrix can filter, sort, and paginate them in the browser
const source: IDataSource = {
  read: () => fetch("/api/orders").then((response) => {
    if (!response.ok) throw new Error(`GET /api/orders answered ${response.status}`);
    return response.json();
  })
};

export default function RecordsLoad({ definition }: { definition: Record<string, unknown> }) {
  const [survey] = useState(() => new Model(definition));   // one model per mount, never per render
  useMountTask(() => {
    // Connect the source in the browser; the server renders the matrix without records
    (survey.getQuestionByName("orders") as QuestionMatrixDynamicModel).dataSource = source;
    return demo(survey);
  });
  return <Survey model={survey} />;
}
// #endregion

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

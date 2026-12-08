// Filter, Sort, and Paginate on the Server: the example page and its texts. The SurveyJS code is in client.tsx, the
// server code in src/server/routes/records-query.ts (POST /api/orders/query and /count).
import { ExampleLayout } from "@/components/example/example-layout";
import { RecordsStatus } from "@/components/example/records-status";
import { exampleMetadata, examplePage, type SearchParams } from "@/lib/example-page";
import RecordsQuery from "./client";

export const generateMetadata = () => exampleMetadata("records-query");

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { data, joinFailed } = await examplePage("records-query", searchParams);
  return (
    <ExampleLayout
      data={data}
      joinFailed={joinFailed}
      description={<p>Delegate data operations to the server when there are too many records to load at once. Use the data source&apos;s <code>capabilities</code> object to choose which operations the server handles. Changing the page, sort order, or filter sends one request, and the server returns the requested data page and the total number of matching records. The client sends the filter as a JSON tree, which the backend translates into a parameterized SQL query.</p>}
      tryThis={<>
        <li>Open <strong>Requests</strong>: one <code>POST /api/orders/query</code> returned 10 records and the total number of orders.</li>
        <li>Switch to another data page or sort by a column. Each change sends one request with new <code>skip</code> or <code>sort</code> values.</li>
        <li>Filter by <strong>Country</strong> or <strong>Status</strong>, or enter a customer or product name in the search bar. Open <strong>Requests</strong> and expand the latest query to see the JSON tree in the <code>filter</code> field.</li>
      </>}
      actions={<RecordsStatus />}
    >
      <RecordsQuery definition={data.page.definition} />
    </ExampleLayout>
  );
}

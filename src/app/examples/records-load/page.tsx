// Load All Records into the Client: the example page and its texts. The SurveyJS code is in client.tsx, the server
// code in src/server/routes/records-load.ts (GET /api/orders).
import { ExampleLayout } from "@/components/example/example-layout";
import { RecordsStatus } from "@/components/example/records-status";
import { exampleMetadata, examplePage, type SearchParams } from "@/lib/example-page";
import RecordsLoad from "./client";

export const generateMetadata = () => exampleMetadata("records-load");

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { data, joinFailed } = await examplePage("records-load", searchParams);
  return (
    <ExampleLayout
      data={data}
      joinFailed={joinFailed}
      description={<p>Load all records from your database in one request and display them in a read-only Dynamic Matrix. The browser filters, sorts, and paginates the records locally, so these actions send no additional requests.</p>}
      tryThis={<>
        <li>Open <strong>Requests</strong> and expand <code>GET /api/orders</code> to see all the orders loaded in one response.</li>
        <li>Switch to another data page, sort by <strong>Amount</strong>, then filter by <strong>Country</strong> or search for a customer the search bar. The matrix updates without sending another request.</li>
        <li>Open <strong>Data</strong> to see how many orders the database holds.</li>
      </>}
      actions={<RecordsStatus />}
    >
      <RecordsLoad definition={data.page.definition} />
    </ExampleLayout>
  );
}

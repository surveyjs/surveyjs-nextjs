// Add, Edit, and Delete Records: the example page and its texts. The SurveyJS code is in client.tsx, the server code
// in src/server/routes/records-edit.ts (POST, PATCH and DELETE /api/orders) and records-load.ts (GET /api/orders).
import { ExampleLayout } from "@/components/example/example-layout";
import { RecordsStatus } from "@/components/example/records-status";
import { StartOver } from "@/components/example/start-over";
import { exampleMetadata, examplePage, type SearchParams } from "@/lib/example-page";
import RecordsEdit from "./client";

export const generateMetadata = () => exampleMetadata("records-edit");

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { data, joinFailed } = await examplePage("records-edit", searchParams);
  return (
    <ExampleLayout
      data={data}
      joinFailed={joinFailed}
      description={<p>Let users add, edit, and delete database records directly in a table. The data source&apos;s <code>keyField</code> identifies each record, and its <code>insert</code>, <code>update</code>, and <code>remove</code> methods send one request per action. Updates include only the fields that changed.</p>}
      tryThis={<>
        <li>Edit a cell, delete a different order, then click <strong>Add Order</strong>. Open <strong>Requests</strong> to see the <code>PATCH</code>, <code>DELETE</code>, and <code>POST</code> requests. Open <strong>Data</strong> to see which orders were added, changed, or removed.</li>
        <li>Expand the <code>PATCH</code> request and check which field the update sent.</li>
        <li>Turn on <strong>Fail the next write</strong>, then edit a cell. The server rejects the update, and the demo shows an error while keeping your edit visible.</li>
        <li>Click <strong>Start over</strong> to restore the sample orders. Your changes affect only your copy of the sample data.</li>
      </>}
      actions={<>
        {/* Demo only: the next POST, PATCH or DELETE carries X-Demo-Fail, and the server answers 503 */}
        <label className="flex items-center gap-2 text-gray-700"><input id="fail-next-write" type="checkbox" />Fail the next write</label>
        <StartOver />
        <RecordsStatus />
      </>}
    >
      <RecordsEdit definition={data.page.definition} />
    </ExampleLayout>
  );
}

// Demo only: Retry after a failed read, and what failed when the orders didn't load or a change didn't save, in the
// action row of the Work with Records pages. src/demo/records.ts fills the message from survey.onDataSourceError and
// clears it after the next request that succeeds.
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RecordsStatus() {
  return <>
    <button id="retry-load" type="button" hidden className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3 font-semibold")}>Retry loading</button>
    <p data-show="records-status" role="status" aria-live="polite" className="m-0 basis-full text-sm text-red-700 empty:hidden"></p>
  </>;
}

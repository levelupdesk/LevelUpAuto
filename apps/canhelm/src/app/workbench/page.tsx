import { Suspense } from "react";
import { Workbench } from "@/components/workbench/Workbench";

export default function Page() {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Loading the workbench…</p>}>
      <Workbench />
    </Suspense>
  );
}

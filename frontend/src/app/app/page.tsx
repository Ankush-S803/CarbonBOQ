import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingNote } from "@/components/StateNote";

import { Workbench } from "./Workbench";

export const metadata: Metadata = { title: "Calculator — CarbonBOQ" };
// Rendered per request so the workbench (which reads the URL) arrives as HTML, not after hydration.
export const dynamic = "force-dynamic";

export default function AppPage() {
  return (
    <Suspense
      fallback={
        // Same minimum height as the workbench, so the footer does not jump.
        <div className="min-h-[80vh]">
          <LoadingNote label="Loading…" />
        </div>
      }
    >
      <Workbench />
    </Suspense>
  );
}

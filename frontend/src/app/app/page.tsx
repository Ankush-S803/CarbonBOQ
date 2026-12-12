import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingNote } from "@/components/StateNote";

import { Workbench } from "./Workbench";

export const metadata: Metadata = { title: "Calculator — CarbonBOQ" };

export default function AppPage() {
  return (
    <Suspense fallback={<LoadingNote label="Loading…" />}>
      <Workbench />
    </Suspense>
  );
}

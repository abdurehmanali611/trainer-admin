"use client";

import { Suspense, type ReactNode } from "react";
import { ApexShell } from "@/components/apex/ApexShell";
import { ApexPageLoader } from "@/components/apex/ApexPageLoader";
import { ApexDashboardProvider } from "@/lib/apex/dashboard-context";
import { CreateTrainerSheetProvider } from "@/lib/apex/create-trainer-sheet";
import { ApexCreateTrainerSheet } from "@/components/apex/onboarding/ApexCreateTrainerSheet";

export function ApexAppLayout({ children }: { children: ReactNode }) {
  return (
    <CreateTrainerSheetProvider>
      <ApexDashboardProvider>
        <Suspense fallback={<ApexPageLoader fullScreen label="Loading…" />}>
          <ApexShell>{children}</ApexShell>
          <ApexCreateTrainerSheet />
        </Suspense>
      </ApexDashboardProvider>
    </CreateTrainerSheetProvider>
  );
}

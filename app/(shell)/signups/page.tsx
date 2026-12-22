"use client";

import { useCallback, useEffect, useState } from "react";
import { Phone } from "lucide-react";
import {
  fetchMonthlySignups,
  invalidateApexCaches,
  type MonthlySignupRow,
} from "@/lib/apex/actions";
import { ApexPageHeader } from "@/components/apex/layout/ApexPageHeader";
import { ApexPanel } from "@/components/apex/layout/ApexPanel";
import { ApexTableSkeleton } from "@/components/apex/layout/ApexTableSkeleton";
import { ApexErrorAlert } from "@/components/apex/layout/ApexErrorAlert";
import { ApexInfoBanner } from "@/components/apex/layout/ApexInfoBanner";
import { ApexSignupsTable } from "@/components/apex/signups/ApexSignupsTable";
import { useLoadCoordinator } from "@/hooks/useLoadCoordinator";
import { useApexDashboard } from "@/lib/apex/dashboard-context";
import { mapApexApiError } from "@/lib/apex/api";
import { ApexCreateTrainerTrigger } from "@/components/apex/onboarding/ApexCreateTrainerTrigger";

const WHATSAPP = ["+251935000642", "+251930272975"];

export default function SignupsPage() {
  const [rows, setRows] = useState<MonthlySignupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const coordinator = useLoadCoordinator();
  const { refresh: refreshSummary } = useApexDashboard();

  const load = useCallback(
    (force = false) => {
      if (force) {
        invalidateApexCaches("apex:signups");
        invalidateApexCaches("apex:trainers");
        invalidateApexCaches("apex:trainer-payments");
        invalidateApexCaches("apex:payments");
      }
      void coordinator.run(async (isStale) => {
        setLoading(true);
        setError(null);
        try {
          const list = await fetchMonthlySignups();
          if (!isStale()) setRows(list);
        } catch (e) {
          const msg = mapApexApiError(e, "Failed to load signups");
          if (!isStale() && msg) setError(msg);
        } finally {
          if (!isStale()) setLoading(false);
        }
      });
    },
    [coordinator],
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-8">
      <ApexPageHeader
        title="New signups"
        description="Trainers that signed up this month — filter by pending, approved, or rejected setup"
        actions={
          <ApexCreateTrainerTrigger size="sm" variant="apex">
            Create trainer manually
          </ApexCreateTrainerTrigger>
        }
      />

      <ApexInfoBanner icon={Phone}>
        Escalation WhatsApp: {WHATSAPP.join(" · ")} · CBE account{" "}
        <span className="font-mono">1000418779358</span>
      </ApexInfoBanner>

      {error ? <ApexErrorAlert message={error} /> : null}

      <ApexPanel>
        {loading ? (
          <ApexTableSkeleton cols={8} />
        ) : (
          <ApexSignupsTable
            rows={rows}
            onChanged={() => {
              load(true);
              void refreshSummary(true);
            }}
          />
        )}
      </ApexPanel>
    </div>
  );
}

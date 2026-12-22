"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MessageSquare, Users, UserX } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";

import {
  applySuggestedTrainerFees,
  banTrainer,
  deleteTrainer,
  fetchTrainerDetail,
  fetchTrainerUsers,
  restoreTrainer,
  suspendTrainer,
  unbanTrainer,
  unsuspendTrainer,
  updateTrainerBilling,
  type TrainerBillingInput,
  type TrainerDetail,
  type TrainerUserMonitoringRow,
} from "@/lib/apex/actions";
import { ApexPageHeader } from "@/components/apex/layout/ApexPageHeader";
import { ApexPageLoader } from "@/components/apex/ApexPageLoader";
import { ApexErrorAlert } from "@/components/apex/layout/ApexErrorAlert";
import { ApexPanel } from "@/components/apex/layout/ApexPanel";
import { ApexDataTable } from "@/components/apex/layout/ApexDataTable";
import { ApexEmptyState } from "@/components/apex/layout/ApexEmptyState";
import { ApexTrainerSummaryStrip } from "@/components/apex/trainer/ApexTrainerSummaryStrip";
import { ApexTrainerBillingSettings } from "@/components/apex/trainer/ApexTrainerBillingSettings";
import { ApexTrainerPaymentsTable } from "@/components/apex/trainer/ApexTrainerPaymentsTable";
import { ApexTrainerAccessControl } from "@/components/apex/trainer/ApexTrainerAccessControl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLoadCoordinator } from "@/hooks/useLoadCoordinator";
import { mapApexApiError } from "@/lib/apex/api";

export default function TrainerDetailPage() {
  const params = useParams<{ trainerId: string }>();
  const trainerId = params?.trainerId ?? "";
  const [detail, setDetail] = useState<TrainerDetail | null>(null);
  const [clients, setClients] = useState<TrainerUserMonitoringRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const coordinator = useLoadCoordinator();

  const load = useCallback(
    async (showLoader = true) => {
      if (!trainerId) return;
      await coordinator.run(async (isStale) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
          const [trainer, clientList] = await Promise.all([
            fetchTrainerDetail(trainerId),
            fetchTrainerUsers(undefined, trainerId),
          ]);
          if (isStale()) return;
          setDetail(trainer);
          setClients(clientList);
        } catch (caught) {
          if (!isStale()) setError(mapApexApiError(caught, "Failed to load trainer"));
        } finally {
          if (!isStale()) setLoading(false);
        }
      });
    },
    [coordinator, trainerId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      await load(false);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const clientColumns = useMemo<ColumnDef<TrainerUserMonitoringRow>[]>(
    () => [
      {
        accessorKey: "userName",
        header: "Client",
        cell: ({ row }) => <span className="font-medium">{row.original.userName}</span>,
      },
      {
        accessorKey: "phone",
        header: "Phone",
        cell: ({ row }) => row.original.phone ?? "—",
      },
      {
        accessorKey: "email",
        header: "Email",
        cell: ({ row }) => row.original.email ?? "—",
      },
      {
        accessorKey: "createdAt",
        header: "Joined",
        cell: ({ row }) =>
          row.original.createdAt
            ? new Date(row.original.createdAt).toLocaleDateString()
            : "—",
      },
      {
        accessorKey: "loginDisabled",
        header: "Access",
        cell: ({ row }) =>
          row.original.loginDisabled ? (
            <Badge variant="destructive">Disabled</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          ),
      },
    ],
    [],
  );

  if (!trainerId) return <ApexErrorAlert message="Trainer not found." />;
  if (loading) return <ApexPageLoader label="Loading trainer…" />;
  if (error) return <ApexErrorAlert message={error} />;
  if (!detail) return <ApexEmptyState icon={UserX} title="Trainer not found" />;

  const saveBilling = (values: TrainerBillingInput) =>
    run(() => updateTrainerBilling(trainerId, values), "Billing updated");

  return (
    <div className="space-y-8">
      <ApexPageHeader
        title={detail.trainerDisplayName}
        description={`Trainer account · ${detail.ownerUserName}`}
        breadcrumbs={[
          { label: "Trainers", href: "/trainers" },
          { label: detail.trainerDisplayName },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/feedback/${detail.trainerId}`}>
                <MessageSquare className="mr-2 h-4 w-4" />
                Open chat
              </Link>
            </Button>
          </div>
        }
      />

      <ApexTrainerSummaryStrip trainer={detail} />

      <div className="grid gap-6 xl:grid-cols-2">
        <ApexTrainerBillingSettings
          trainer={detail}
          busy={busy}
          onSave={saveBilling}
          onApplyCatalog={() =>
            run(() => applySuggestedTrainerFees(trainerId), "Catalog pricing applied")
          }
        />
        <ApexTrainerAccessControl
          trainer={detail}
          reason={reason}
          busy={busy}
          onReasonChange={setReason}
          onSuspend={() => run(() => suspendTrainer(trainerId, reason), "Trainer suspended")}
          onBan={() => run(() => banTrainer(trainerId, reason), "Trainer banned")}
          onUnsuspend={() => run(() => unsuspendTrainer(trainerId), "Trainer unsuspended")}
          onUnban={() => run(() => unbanTrainer(trainerId), "Trainer unbanned")}
          onDelete={() => run(() => deleteTrainer(trainerId, reason), "Trainer deleted")}
          onRestore={() => run(() => restoreTrainer(trainerId), "Trainer restored")}
        />
      </div>

      <ApexTrainerPaymentsTable
        payments={detail.recentPayments}
        busy={busy}
        onChanged={() => void load(false)}
      />

      <ApexPanel className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[oklch(0.8_0.05_85)]" />
          <h2 className="text-base font-semibold">Clients</h2>
          <Badge variant="outline" className="ml-auto">
            {clients.length}
          </Badge>
        </div>
        {clients.length === 0 ? (
          <ApexEmptyState
            icon={Users}
            title="No clients yet"
            description="Clients created through the trainer app will show up here."
          />
        ) : (
          <ApexDataTable
            columns={clientColumns}
            data={clients}
            searchPlaceholder="Search clients…"
          />
        )}
      </ApexPanel>

      <ApexPanel className="grid gap-4 p-5 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Email</p>
          <p>{detail.email || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Phone</p>
          <p>{detail.phone || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Contact name</p>
          <p>{detail.fullName || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Joined</p>
          <p>
            {detail.createdAt ? new Date(detail.createdAt).toLocaleDateString() : "—"}
          </p>
        </div>
      </ApexPanel>
    </div>
  );
}

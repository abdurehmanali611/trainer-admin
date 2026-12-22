"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Receipt } from "lucide-react";

import { ApexDataTable } from "@/components/apex/layout/ApexDataTable";
import { Badge } from "@/components/ui/badge";
import { ApexTrainerTabShell } from "@/components/apex/trainer/ApexTrainerTabShell";
import { ApexEmptyState } from "@/components/apex/layout/ApexEmptyState";
import { ApexApproveRejectActions } from "@/components/apex/layout/ApexApproveRejectActions";
import {
  approvePayment,
  rejectPayment,
  type TrainerDetail,
} from "@/lib/apex/actions";

type Payment = TrainerDetail["recentPayments"][number];

type Props = {
  payments: Payment[];
  busy: boolean;
  onChanged: () => void;
};

function statusBadge(status: string) {
  const value = status.toLowerCase();
  if (value === "approved") return <Badge variant="success">Approved</Badge>;
  if (value === "pending") return <Badge variant="warning">Pending</Badge>;
  if (value === "rejected") return <Badge variant="destructive">Rejected</Badge>;
  return (
    <Badge variant="outline" className="capitalize">
      {status}
    </Badge>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export function ApexTrainerPaymentsTable({ payments, busy, onChanged }: Props) {
  const [actingId, setActingId] = useState<number | null>(null);

  const run = async (id: number, action: () => Promise<unknown>) => {
    setActingId(id);
    try {
      await action();
      toast.success("Payment updated");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    } finally {
      setActingId(null);
    }
  };

  const columns = useMemo<ColumnDef<Payment>[]>(
    () => [
      {
        accessorKey: "paymentKind",
        header: "Kind",
        cell: ({ row }) => (
          <span className="capitalize">{row.original.paymentKind}</span>
        ),
      },
      {
        accessorKey: "amountETB",
        header: "Amount",
        cell: ({ row }) => `${row.original.amountETB.toLocaleString()} ETB`,
      },
      {
        accessorKey: "transactionRef",
        header: "Transaction ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.transactionRef}</span>
        ),
      },
      {
        accessorKey: "submittedAt",
        header: "Submitted",
        cell: ({ row }) => formatDate(row.original.submittedAt),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => statusBadge(row.original.status),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) =>
          row.original.status === "pending" ? (
            <ApexApproveRejectActions
              busy={actingId === row.original.id}
              onApprove={() =>
                run(row.original.id, () => approvePayment(row.original.id))
              }
              onReject={(reason) =>
                run(row.original.id, () => rejectPayment(row.original.id, reason))
              }
            />
          ) : null,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actingId],
  );

  return (
    <ApexTrainerTabShell
      title="Payment history"
      description="Every setup and yearly payment reference submitted for this trainer."
      icon={Receipt}
      tone="teal"
    >
      {payments.length === 0 ? (
        <ApexEmptyState
          icon={Receipt}
          title="No payments yet"
          description="Setup and yearly submissions will appear here."
        />
      ) : (
        <ApexDataTable
          columns={columns}
          data={payments}
          searchPlaceholder="Search payments…"
        />
      )}
    </ApexTrainerTabShell>
  );
}

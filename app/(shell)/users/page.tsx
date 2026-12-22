"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Users } from "lucide-react";
import { toast } from "sonner";

import { ApexDataTable } from "@/components/apex/layout/ApexDataTable";
import { ApexPageHeader } from "@/components/apex/layout/ApexPageHeader";
import { ApexPanel } from "@/components/apex/layout/ApexPanel";
import { ApexEmptyState } from "@/components/apex/layout/ApexEmptyState";
import { ApexTableSkeleton } from "@/components/apex/layout/ApexTableSkeleton";
import { ApexErrorAlert } from "@/components/apex/layout/ApexErrorAlert";
import { ApexSearchInput } from "@/components/apex/layout/ApexSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fetchTrainerUsers,
  setUserLoginDisabled,
  type TrainerUserMonitoringRow,
} from "@/lib/apex/actions";
import { useLoadCoordinator } from "@/hooks/useLoadCoordinator";
import { mapApexApiError } from "@/lib/apex/api";

export default function ClientsPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [clients, setClients] = useState<TrainerUserMonitoringRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const coordinator = useLoadCoordinator();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(() => {
    void coordinator.run(async (isStale) => {
      setLoading(true);
      setError(null);
      try {
        const rows = await fetchTrainerUsers(debouncedSearch || undefined);
        if (!isStale()) setClients(rows);
      } catch (caught) {
        const message = mapApexApiError(caught, "Failed to load clients");
        if (!isStale() && message) setError(message);
      } finally {
        if (!isStale()) setLoading(false);
      }
    });
  }, [coordinator, debouncedSearch]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (client: TrainerUserMonitoringRow) => {
    setBusyId(client.id);
    try {
      await setUserLoginDisabled(client.id, !client.loginDisabled);
      toast.success(client.loginDisabled ? "Client access restored" : "Client access disabled");
      load();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Could not update access");
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<ColumnDef<TrainerUserMonitoringRow>[]>(
    () => [
      {
        accessorKey: "userName",
        header: "Client",
        cell: ({ row }) => <span className="font-medium">{row.original.userName}</span>,
      },
      {
        accessorKey: "trainerDisplayName",
        header: "Trainer",
        cell: ({ row }) => (
          <Link
            href={`/trainers/${encodeURIComponent(row.original.trainerId)}`}
            className="text-sm hover:underline"
          >
            {row.original.trainerDisplayName}
          </Link>
        ),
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
        id: "access",
        header: "Access",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant={row.original.loginDisabled ? "destructive" : "success"}>
              {row.original.loginDisabled ? "Disabled" : "Active"}
            </Badge>
            <Button
              size="sm"
              variant="ghost"
              disabled={busyId === row.original.id}
              onClick={() => void toggle(row.original)}
            >
              {row.original.loginDisabled ? "Enable" : "Disable"}
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId],
  );

  return (
    <div className="space-y-8">
      <ApexPageHeader
        title="Clients"
        description="Every client account across all trainers."
      />

      <ApexSearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search client, phone, email, or trainer…"
      />

      {error ? <ApexErrorAlert message={error} /> : null}

      <ApexPanel>
        {loading ? (
          <ApexTableSkeleton cols={6} />
        ) : clients.length === 0 ? (
          <ApexEmptyState
            icon={Users}
            title="No clients found"
            description={
              debouncedSearch
                ? "Try a different search term."
                : "Clients created in the trainer app will appear here."
            }
          />
        ) : (
          <ApexDataTable
            data={clients}
            columns={columns}
            noun="clients"
            pageSize={15}
          />
        )}
      </ApexPanel>
    </div>
  );
}

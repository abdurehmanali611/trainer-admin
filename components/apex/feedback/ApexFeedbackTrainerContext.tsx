"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchFeedbackTrainerContext, type TrainerDetail } from "@/lib/apex/actions";
import {
  AccountStatusBadge,
  SubscriptionStatusBadge,
} from "@/components/apex/StatusBadge";
import { ApexPanel } from "@/components/apex/layout/ApexPanel";
import { Skeleton } from "@/components/ui/skeleton";

export function ApexFeedbackTrainerContext({ trainerId }: { trainerId: string }) {
  const [ctx, setCtx] = useState<TrainerDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchFeedbackTrainerContext(trainerId)
      .then(setCtx)
      .finally(() => setLoading(false));
  }, [trainerId]);

  if (loading) {
    return (
      <ApexPanel className="space-y-2 p-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </ApexPanel>
    );
  }

  if (!ctx) return null;

  return (
    <ApexPanel className="p-4 text-sm">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Support context
      </p>
      <div className="flex flex-wrap gap-2">
        <AccountStatusBadge status={ctx.accountStatus} />
        <SubscriptionStatusBadge status={ctx.subscriptionStatus} />
      </div>
      <ul className="mt-3 space-y-1 text-muted-foreground">
        <li>
          Setup: {ctx.setupFeeApproved ? "approved" : "pending"} ·{" "}
          {ctx.setupFeeETB.toLocaleString()} ETB
        </li>
        <li>
          Paid until:{" "}
          {ctx.subscriptionPaidUntil
            ? new Date(ctx.subscriptionPaidUntil).toLocaleDateString()
            : "—"}
        </li>
        {ctx.paymentTransactionRef ? (
          <li className="font-mono text-xs">Ref: {ctx.paymentTransactionRef}</li>
        ) : null}
      </ul>
      <Link
        href={`/trainers/${encodeURIComponent(trainerId)}`}
        className="mt-3 inline-block text-xs font-medium text-[oklch(0.78_0.04_85)] hover:underline"
      >
        Open trainer profile →
      </Link>
    </ApexPanel>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeDollarSign, Save } from "lucide-react";
import { toast } from "sonner";

import { ApexPageHeader } from "@/components/apex/layout/ApexPageHeader";
import { ApexPageLoader } from "@/components/apex/ApexPageLoader";
import { ApexPanel } from "@/components/apex/layout/ApexPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchPricingRules,
  upsertPricingRule,
  type PricingRuleRow,
} from "@/lib/apex/actions";

export default function PricingPage() {
  const [plan, setPlan] = useState<PricingRuleRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [setupFee, setSetupFee] = useState("15000");
  const [yearlyFee, setYearlyFee] = useState("20000");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);

  const applyPlan = (row: PricingRuleRow | null) => {
    setPlan(row);
    setSetupFee(String(row?.setupFeeETB ?? 15000));
    setYearlyFee(String(row?.yearlyFeeETB ?? 20000));
    setDescription(row?.description ?? "");
    setActive(row?.isActive ?? true);
  };

  const load = useCallback(async () => {
    try {
      const rows = await fetchPricingRules();
      applyPlan(rows.find((row) => row.isActive) ?? rows[0] ?? null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load pricing");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    const setup = Number(setupFee);
    const yearly = Number(yearlyFee);
    if (!Number.isFinite(setup) || setup < 0 || !Number.isFinite(yearly) || yearly < 0) {
      toast.error("Enter valid fee amounts.");
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertPricingRule({
        id: plan?.id,
        setupFeeETB: setup,
        yearlyFeeETB: yearly,
        description,
        isActive: active,
      });
      applyPlan(saved ?? plan);
      toast.success("Pricing updated");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save pricing");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ApexPageLoader label="Loading pricing…" />;

  return (
    <div className="space-y-8">
      <ApexPageHeader
        title="Pricing"
        description="One platform plan for every trainer. New trainers start on these fees; individual overrides can be set from a trainer's profile."
        breadcrumbs={[{ label: "Pricing" }]}
      />

      <ApexPanel className="space-y-6 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[oklch(0.32_0.05_85)] text-[oklch(0.9_0.05_85)] ring-1 ring-[oklch(0.7_0.08_85/0.35)]">
            <BadgeDollarSign className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-lg font-semibold leading-tight">Standard trainer plan</h2>
            <p className="text-sm text-muted-foreground">
              Charged in Ethiopian Birr. Yearly access runs for 365 days.
            </p>
          </div>
          <Badge className="shrink-0">{plan ? "Catalog plan" : "New plan"}</Badge>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="setup-fee">Setup fee (ETB)</Label>
            <Input
              id="setup-fee"
              type="number"
              min={0}
              step={500}
              className="h-11 tabular-nums"
              value={setupFee}
              onChange={(event) => setSetupFee(event.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">One-time onboarding charge</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="yearly-fee">Yearly fee (ETB)</Label>
            <Input
              id="yearly-fee"
              type="number"
              min={0}
              step={1000}
              className="h-11 tabular-nums"
              value={yearlyFee}
              onChange={(event) => setYearlyFee(event.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">Paid once a year, covers 365 days</p>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What this plan includes"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/8 bg-white/3 px-4 py-3">
          <div>
            <p className="text-sm font-medium">Active plan</p>
            <p className="text-xs text-muted-foreground">
              New signups use the active plan&apos;s setup and yearly fees.
            </p>
          </div>
          <Switch checked={active} onCheckedChange={setActive} />
        </div>

        <div className="flex justify-end">
          <Button onClick={() => void save()} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving…" : "Save plan"}
          </Button>
        </div>
      </ApexPanel>
    </div>
  );
}

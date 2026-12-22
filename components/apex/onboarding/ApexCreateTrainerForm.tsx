"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ApexOptionCombobox } from "@/components/apex/ApexOptionCombobox";
import { PhoneInput } from "@/components/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  apexCreateTrainer,
  fetchApexSalesAgents,
  type SalesAgentRow,
  type TrainerOnboardingResult,
} from "@/lib/apex/actions";

type Props = {
  onCreated: (result: TrainerOnboardingResult) => void;
  onNavigateWithoutOwner?: () => void;
};

export function ApexCreateTrainerForm({ onCreated }: Props) {
  const [agents, setAgents] = useState<SalesAgentRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    gym_name: "",
    full_name: "",
    phone: "",
    email: "",
    username: "",
    password: "",
    sales_agent_id: "",
  });

  useEffect(() => {
    void fetchApexSalesAgents()
      .then(setAgents)
      .catch(() => setAgents([]));
  }, []);

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.username.trim() || !form.password) {
      toast.error("Username and password are required.");
      return;
    }
    setSaving(true);
    try {
      const result = await apexCreateTrainer({
        username: form.username.trim(),
        password: form.password,
        gym_name: form.gym_name.trim() || undefined,
        full_name: form.full_name.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        sales_agent_id: form.sales_agent_id ? Number(form.sales_agent_id) : null,
      });
      toast.success("Trainer account created.");
      onCreated(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create trainer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="gym_name">Gym / business name</Label>
          <Input
            id="gym_name"
            value={form.gym_name}
            onChange={(event) => update("gym_name", event.target.value)}
            placeholder="Power House Gym"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="full_name">Contact name</Label>
          <Input
            id="full_name"
            value={form.full_name}
            onChange={(event) => update("full_name", event.target.value)}
            placeholder="Abebe Kebede"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <PhoneInput
            id="phone"
            defaultCountry="ET"
            international
            value={form.phone}
            onChange={(value) => update("phone", value ?? "")}
            placeholder="+2519..."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={(event) => update("email", event.target.value)}
            placeholder="owner@example.com"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">Login username</Label>
          <Input
            id="username"
            value={form.username}
            onChange={(event) => update("username", event.target.value)}
            placeholder="powerhouse"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Temporary password</Label>
          <Input
            id="password"
            type="password"
            value={form.password}
            onChange={(event) => update("password", event.target.value)}
            required
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="sales_agent">Sales agent (optional)</Label>
          <ApexOptionCombobox
            id="sales_agent"
            value={form.sales_agent_id}
            onChange={(value) => update("sales_agent_id", value)}
            options={[
              { value: "", label: "No agent" },
              ...agents.map((agent) => ({
                value: String(agent.id),
                label: agent.displayName,
                hint: [agent.phone, agent.isActive ? null : "inactive"]
                  .filter(Boolean)
                  .join(" · ") || undefined,
              })),
            ]}
            placeholder="No agent"
            searchPlaceholder="Search agents…"
            emptyText="No sales agent found."
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Admin-created trainers get a free trial. Setup fee stays unpaid until they
        submit payment from the trainer app.
      </p>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Creating…" : "Create trainer"}
      </Button>
    </form>
  );
}

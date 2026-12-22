"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import {
  broadcastApexChatToTrainers,
  fetchTrainers,
} from "@/lib/apex/actions";
import { mapApexApiError } from "@/lib/apex/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApexTrainerMultiPicker } from "@/components/apex/feedback/ApexTrainerMultiPicker";

type Props = {
  onDone?: () => void;
};

export function ApexBroadcastChatDialog({ onDone }: Props) {
  const [open, setOpen] = useState(false);
  const [loadingTrainers, setLoadingTrainers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [trainerIds, setTrainerIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [options, setOptions] = useState<
    { trainerId: string; trainerDisplayName: string }[]
  >([]);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      setLoadingTrainers(true);
      try {
        const list = await fetchTrainers();
        setOptions(
          list
            .filter((t) => String(t.accountStatus || "").toLowerCase() === "active")
            .map((t) => ({
              trainerId: t.trainerId,
              trainerDisplayName: t.trainerDisplayName,
            }))
            .sort((a, b) =>
              a.trainerDisplayName.localeCompare(b.trainerDisplayName),
            ),
        );
      } catch (e) {
        toast.error(mapApexApiError(e, "Could not load trainers"));
      } finally {
        setLoadingTrainers(false);
      }
    })();
  }, [open]);

  const canSubmit =
    trainerIds.length > 0 &&
    Boolean(message.trim()) &&
    !submitting &&
    !loadingTrainers;

  const handleBroadcast = async () => {
    if (trainerIds.length === 0) {
      toast.error("Select at least one trainer");
      return;
    }
    if (!message.trim()) {
      toast.error("Enter a broadcast message");
      return;
    }
    setSubmitting(true);
    try {
      const result = await broadcastApexChatToTrainers(trainerIds, message.trim());
      if (result.sentCount > 0) {
        toast.success(
          `Broadcast sent to ${result.sentCount} trainer${result.sentCount === 1 ? "" : "s"}`,
        );
      } else {
        toast.error("Broadcast failed");
      }
      setOpen(false);
      setTrainerIds([]);
      setMessage("");
      onDone?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Broadcast failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setTrainerIds([]);
          setMessage("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="default" className="gap-2">
          <Megaphone className="h-4 w-4" />
          Broadcast
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Broadcast to trainers</DialogTitle>
          <DialogDescription>
            Select trainers that should receive this message. Each gets the same
            opening message in their chat thread.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="apex-broadcast-trainers">
              Trainers <span className="text-destructive">*</span>
            </Label>
            <ApexTrainerMultiPicker
              id="apex-broadcast-trainers"
              options={options}
              value={trainerIds}
              onValueChange={setTrainerIds}
              loading={loadingTrainers}
              disabled={submitting}
            />
            <p className="text-xs text-muted-foreground">
              Only active trainers appear here.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="apex-broadcast-message">
              Message <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="apex-broadcast-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Announcement for selected trainers…"
              rows={4}
              disabled={submitting}
              className="w-full resize-none"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="apex"
            size="lg"
            className="w-full sm:w-auto"
            disabled={!canSubmit}
            onClick={() => void handleBroadcast()}
          >
            {submitting
              ? "Sending…"
              : trainerIds.length > 0
                ? `Send to ${trainerIds.length}`
                : "Send broadcast"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

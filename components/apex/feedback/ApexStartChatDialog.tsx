"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MessageCirclePlus } from "lucide-react";
import { toast } from "sonner";
import { fetchTrainers, startApexChatWithTrainer } from "@/lib/apex/actions";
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
import { ApexTrainerPicker } from "@/components/apex/feedback/ApexTrainerPicker";

type Props = {
  defaultTrainerId?: string;
  /** @deprecated Use defaultTrainerId */
  defaultTin?: string;
  onDone?: () => void;
  trigger?: ReactNode;
};

export function ApexStartChatDialog({
  defaultTrainerId,
  defaultTin,
  onDone,
  trigger,
}: Props) {
  const router = useRouter();
  const initial = defaultTrainerId ?? defaultTin ?? "";
  const [open, setOpen] = useState(false);
  const [loadingTrainers, setLoadingTrainers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [trainerId, setTrainerId] = useState(initial);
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
    Boolean(trainerId.trim()) && Boolean(message.trim()) && !submitting;

  const handleStart = async () => {
    if (!trainerId.trim()) {
      toast.error("Select a trainer");
      return;
    }
    if (!message.trim()) {
      toast.error("Enter an opening message");
      return;
    }
    setSubmitting(true);
    try {
      const thread = await startApexChatWithTrainer(trainerId.trim(), message.trim());
      toast.success("Chat opened");
      setOpen(false);
      setTrainerId(initial);
      setMessage("");
      onDone?.();
      router.push(`/feedback/${thread.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start chat");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && initial) setTrainerId(initial);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="apex" size="default" className="gap-2">
            <MessageCirclePlus className="h-4 w-4" />
            Start chat
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Start a trainer chat</DialogTitle>
          <DialogDescription>
            Pick a trainer and write your opening message — both are required.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="apex-chat-trainer">
              Trainer <span className="text-destructive">*</span>
            </Label>
            <ApexTrainerPicker
              id="apex-chat-trainer"
              options={options}
              value={trainerId}
              onValueChange={setTrainerId}
              loading={loadingTrainers}
              disabled={submitting}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="apex-chat-message">
              Opening message <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="apex-chat-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Hi — we're checking in about your subscription…"
              rows={3}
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
            onClick={() => void handleStart()}
          >
            {submitting ? "Opening…" : "Open chat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

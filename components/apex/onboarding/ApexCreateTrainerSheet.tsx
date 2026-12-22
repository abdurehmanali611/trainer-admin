"use client";

import { useRouter } from "next/navigation";
import { ApexCreateTrainerForm } from "@/components/apex/onboarding/ApexCreateTrainerForm";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCreateTrainerSheet } from "@/lib/apex/create-trainer-sheet";

export function ApexCreateTrainerSheet() {
  const router = useRouter();
  const { open, setOpen } = useCreateTrainerSheet();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <SheetHeader className="shrink-0 border-b border-border/60 px-6 py-5 text-left">
          <SheetTitle className="text-xl tracking-tight">Create trainer</SheetTitle>
          <SheetDescription className="text-pretty leading-relaxed">
            Register a trainer or gym owner. New accounts start on a free trial —
            setup fee stays unpaid until they submit payment.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <ApexCreateTrainerForm
            key={open ? "create-trainer-open" : "create-trainer-closed"}
            onCreated={(result) => {
              setOpen(false);
              router.push(`/trainers/${encodeURIComponent(result.trainerId)}`);
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

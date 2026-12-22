"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { useCreateTrainerSheet } from "@/lib/apex/create-trainer-sheet";

type Props = Omit<ComponentProps<typeof Button>, "onClick"> & {
  onOpen?: () => void;
};

export function ApexCreateTrainerTrigger({ onOpen, children, ...props }: Props) {
  const { openCreateTrainerSheet } = useCreateTrainerSheet();

  return (
    <Button
      type="button"
      {...props}
      onClick={() => {
        openCreateTrainerSheet();
        onOpen?.();
      }}
    >
      {children}
    </Button>
  );
}

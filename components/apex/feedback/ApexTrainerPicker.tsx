"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type TrainerPickerOption = {
  trainerId: string;
  trainerDisplayName: string;
};

type Props = {
  options: TrainerPickerOption[];
  value: string;
  onValueChange: (trainerId: string) => void;
  disabled?: boolean;
  loading?: boolean;
  id?: string;
};

export function ApexTrainerPicker({
  options,
  value,
  onValueChange,
  disabled,
  loading,
  id,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(
    () => options.find((o) => o.trainerId === value),
    [options, value],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || loading}
          className="h-11 w-full cursor-pointer justify-between font-normal shadow-sm"
        >
          {loading
            ? "Loading trainers…"
            : selected
              ? `${selected.trainerDisplayName} (${selected.trainerId})`
              : "Select trainer…"}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command>
          <CommandInput placeholder="Search name or ID…" />
          <CommandList>
            <CommandEmpty>No trainer found.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.trainerId}
                  value={`${o.trainerDisplayName} ${o.trainerId}`}
                  onSelect={() => {
                    onValueChange(o.trainerId);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === o.trainerId ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="truncate">{o.trainerDisplayName}</span>
                  <span className="ml-2 shrink-0 font-mono text-xs text-muted-foreground">
                    {o.trainerId}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

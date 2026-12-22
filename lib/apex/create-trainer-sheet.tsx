"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type CreateTrainerSheetContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  openCreateTrainerSheet: () => void;
};

const CreateTrainerSheetContext = createContext<CreateTrainerSheetContextValue | null>(
  null,
);

export function CreateTrainerSheetProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openCreateTrainerSheet = useCallback(() => setOpen(true), []);

  const value = useMemo(
    () => ({ open, setOpen, openCreateTrainerSheet }),
    [open, openCreateTrainerSheet],
  );

  return (
    <CreateTrainerSheetContext.Provider value={value}>
      {children}
    </CreateTrainerSheetContext.Provider>
  );
}

export function useCreateTrainerSheet() {
  const ctx = useContext(CreateTrainerSheetContext);
  if (!ctx) {
    throw new Error("useCreateTrainerSheet must be used within CreateTrainerSheetProvider");
  }
  return ctx;
}

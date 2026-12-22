import type { ReactNode } from "react";
import { ApexAppLayout } from "@/components/apex/ApexAppLayout";

export default function ShellLayout({ children }: { children: ReactNode }) {
  return <ApexAppLayout>{children}</ApexAppLayout>;
}

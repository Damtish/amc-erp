"use client";

import { createContext, useContext } from "react";

export type FinanceShellContextValue = {
  academicYear: string;
  branch: string;
  exportPermission: "finance.reports.export";
  generatedBy: string;
  userRole: string;
};

const FinanceShellContext = createContext<FinanceShellContextValue | null>(null);

export function FinanceShellProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: FinanceShellContextValue;
}) {
  return <FinanceShellContext.Provider value={value}>{children}</FinanceShellContext.Provider>;
}

export function useFinanceShell() {
  const context = useContext(FinanceShellContext);

  if (!context) {
    throw new Error("useFinanceShell must be used within FinanceShellProvider.");
  }

  return context;
}

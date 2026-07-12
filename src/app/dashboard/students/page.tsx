import type { Metadata } from "next";

import { FinanceStudentsPage } from "@/components/dashboard/finance-students-page";
import { branding } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Finance Students | ${branding.systemName}`,
  description: `Finance-only student records for ${branding.officialCollegeName}.`,
};

export default function StudentsPage() {
  return <FinanceStudentsPage />;
}

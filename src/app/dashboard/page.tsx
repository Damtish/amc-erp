import type { Metadata } from "next";

import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { dashboardPrototypeData } from "@/lib/demo-data";
import { branding } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Finance Dashboard | ${branding.systemName}`,
  description: `Prototype finance dashboard for ${branding.officialCollegeName}.`,
};

export default function DashboardPage() {
  return <DashboardOverview data={dashboardPrototypeData} />;
}

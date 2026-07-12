import type { Metadata } from "next";

import { StaffLoginForm } from "@/components/layout/staff-login-form";
import { branding } from "@/lib/branding";

export const metadata: Metadata = {
  title: `${branding.systemName} | ${branding.subtitle}`,
  description: `${branding.officialCollegeName} staff login for ${branding.systemName}.`,
};

export default function Home() {
  return <StaffLoginForm />;
}

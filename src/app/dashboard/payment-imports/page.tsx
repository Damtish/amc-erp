import type { Metadata } from "next";

import { branding } from "@/lib/branding";
import { PaymentImportsPage } from "@/components/imports/payment-imports-page";

export const metadata: Metadata = {
  title: `Payment Imports | ${branding.systemName}`,
  description: `Finance-only payment import prototype for ${branding.officialCollegeName}.`,
};

export default function PaymentImportsRoute() {
  return <PaymentImportsPage />;
}


import type { DashboardPrototypeData } from "@/types/dashboard";

import { FinancialAttentionPanel } from "@/components/dashboard/financial-attention-panel";
import { MonthlyCollectionChart } from "@/components/dashboard/monthly-collection-chart";
import { PendingApprovalsPanel } from "@/components/dashboard/pending-approvals-panel";
import { PaymentStatusChart } from "@/components/dashboard/payment-status-chart";
import { RecentPaymentsPanel } from "@/components/dashboard/recent-payments-panel";
import { SummaryCards } from "@/components/dashboard/summary-cards";

type DashboardOverviewProps = {
  data: DashboardPrototypeData;
};

export function DashboardOverview({ data }: DashboardOverviewProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white px-5 py-6 shadow-sm sm:px-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.26em] text-amber-800">
              Prototype Data
            </span>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Finance dashboard
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-base">
              A responsive finance workspace for AMC ERP using clearly labeled demonstration data.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                Academic year
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-950">{data.academicYear}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                Branch
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-950">{data.branch}</p>
            </div>
          </div>
        </div>
      </section>

      <SummaryCards cards={data.summaryCards} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)] xl:items-stretch">
        <MonthlyCollectionChart data={data.monthlyCollections} />
        <PaymentStatusChart data={data.paymentStatus} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]">
        <RecentPaymentsPanel items={data.recentPayments} />
        <PendingApprovalsPanel items={data.pendingApprovals} />
      </div>

      <FinancialAttentionPanel items={data.financialAttention} />
    </div>
  );
}

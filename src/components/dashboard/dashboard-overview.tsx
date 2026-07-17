"use client";

import { useEffect, useState } from "react";

import { FinancialAttentionPanel } from "@/components/dashboard/financial-attention-panel";
import { MonthlyCollectionChart } from "@/components/dashboard/monthly-collection-chart";
import { PendingApprovalsPanel } from "@/components/dashboard/pending-approvals-panel";
import { PaymentStatusChart } from "@/components/dashboard/payment-status-chart";
import { RecentPaymentsPanel } from "@/components/dashboard/recent-payments-panel";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { loadPrototypeDailyReceivedPaymentsExecutiveReport, loadPrototypeDailyReceivedPaymentsRecords } from "@/lib/imports/daily-received-payments-indexeddb";
import { loadPrototypeFinanceStudentDetailsFromIndexedDb, usePrototypeStudentMasterStore } from "@/lib/imports/student-master-indexeddb";
import { usePrototypeDailyReceivedPaymentsStore } from "@/lib/imports/daily-received-payments-indexeddb";
import type { DashboardPrototypeData, FinancialAttentionItem, PaymentStatusSlice, RecentPayment, SummaryCard } from "@/types/dashboard";
import type { LegacyDailyReceivedPaymentRecord } from "@/types/received-transactions";
import type { PrototypeFinanceStudentDetail } from "@/types/student-master-posting";
import type { LegacyDailyReceivedPaymentsExecutiveReport } from "@/types/received-transactions";

type DashboardOverviewProps = {
  data: DashboardPrototypeData;
};

function countStudents(students: PrototypeFinanceStudentDetail[], status: "Active" | "Inactive" | "Pending" | "Not Yet Charged") {
  if (status === "Not Yet Charged") {
    return students.filter((student) => student.paymentStatus === "Not Yet Charged").length;
  }

  return students.filter((student) => student.financialClearance === status).length;
}

function buildSummaryCards(data: DashboardPrototypeData, students: PrototypeFinanceStudentDetail[], report: LegacyDailyReceivedPaymentsExecutiveReport | null): SummaryCard[] {
  if (!report) {
    return data.summaryCards;
  }

  return [
    {
      ...data.summaryCards[0],
      value: students.length,
    },
    {
      ...data.summaryCards[1],
      value: countStudents(students, "Active"),
    },
    {
      ...data.summaryCards[2],
      value: countStudents(students, "Inactive"),
    },
    {
      ...data.summaryCards[3],
      value: countStudents(students, "Pending"),
    },
    {
      ...data.summaryCards[4],
      value: countStudents(students, "Not Yet Charged"),
    },
  ];
}

function buildPaymentStatus(data: DashboardPrototypeData, report: LegacyDailyReceivedPaymentsExecutiveReport | null): PaymentStatusSlice[] {
  if (!report) {
    return data.paymentStatus;
  }

  return [
    {
      label: "Fully Paid",
      count: report.fullyPaidStudents,
      tone: "emerald",
    },
    {
      label: "Partially Paid",
      count: report.partiallyPaidStudents,
      tone: "amber",
    },
    {
      label: "Not Paid",
      count: report.notPaidStudents,
      tone: "rose",
    },
    {
      label: "Pending Approval",
      count: report.importBatchesAwaitingReview,
      tone: "sky",
    },
    {
      label: "Not Yet Charged",
      count: report.notYetChargedStudents,
      tone: "slate",
    },
  ];
}

function buildRecentPayments(data: DashboardPrototypeData, records: LegacyDailyReceivedPaymentRecord[]): RecentPayment[] {
  if (!records.length) {
    return data.recentPayments;
  }

  return records.slice(0, 8).map((record) => ({
    amount: record.amount,
    date: record.paidOn,
    paymentPeriod: record.paymentPeriod || record.normalized.paymentPeriod || "-",
    status:
      record.validationResult === "Error"
        ? "Review Required"
        : record.classification.startsWith("Already Imported")
          ? record.classification
          : record.classification === "Reference Conflict"
            ? "Reference Conflict"
            : record.classification === "Potential Duplicate"
              ? "Potential Duplicate"
              : "Posted",
    student: record.normalized.name || record.raw.name || "-",
    studentId: record.normalizedStudentId || record.raw.studentId || "-",
    tone:
      record.validationResult === "Error"
        ? "rose"
        : record.classification.startsWith("Already Imported")
          ? "slate"
          : record.classification === "Reference Conflict"
            ? "rose"
            : record.classification === "Potential Duplicate"
              ? "amber"
              : "emerald",
  }));
}

function buildFinancialAttention(data: DashboardPrototypeData, report: LegacyDailyReceivedPaymentsExecutiveReport | null): FinancialAttentionItem[] {
  if (!report) {
    return data.financialAttention;
  }

  return data.financialAttention.map((item) => {
    if (item.label === "Unmatched bank transactions") {
      return { ...item, count: report.unmatchedPayments };
    }

    if (item.label === "Overdue students") {
      return { ...item, count: report.notPaidStudents };
    }

    if (item.label === "Import batches requiring review") {
      return { ...item, count: report.importBatchesAwaitingReview };
    }

    return item;
  });
}

function buildLiveDashboardData(
  fallback: DashboardPrototypeData,
  students: PrototypeFinanceStudentDetail[],
  report: LegacyDailyReceivedPaymentsExecutiveReport | null,
  paymentRecords: LegacyDailyReceivedPaymentRecord[],
): DashboardPrototypeData {
  return {
    ...fallback,
    summaryCards: buildSummaryCards(fallback, students, report),
    paymentStatus: buildPaymentStatus(fallback, report),
    recentPayments: buildRecentPayments(fallback, paymentRecords),
    financialAttention: buildFinancialAttention(fallback, report),
  };
}

export function DashboardOverview({ data }: DashboardOverviewProps) {
  const [liveData, setLiveData] = useState(data);
  const { store: prototypeStudentMasterRuntime } = usePrototypeStudentMasterStore();
  const { store: prototypeDailyReceivedPaymentsRuntime } = usePrototypeDailyReceivedPaymentsStore();

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      try {
        const [students, report, paymentRecords] = await Promise.all([
          loadPrototypeFinanceStudentDetailsFromIndexedDb(),
          loadPrototypeDailyReceivedPaymentsExecutiveReport(),
          loadPrototypeDailyReceivedPaymentsRecords(),
        ]);

        if (cancelled) {
          return;
        }

        setLiveData(buildLiveDashboardData(data, students, report, paymentRecords));
      } catch (error) {
        console.warn("Unable to load live dashboard data from IndexedDB.", error);
        if (!cancelled) {
          setLiveData(data);
        }
      }
    }

    void loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, [data, prototypeDailyReceivedPaymentsRuntime.lastUpdatedVersion, prototypeStudentMasterRuntime.lastUpdatedVersion]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white px-5 py-6 shadow-sm sm:px-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.26em] text-amber-800">
              Prototype Data
            </span>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Finance dashboard</h2>
            <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-base">
              A responsive finance workspace for AMC ERP using clearly labeled demonstration data.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Academic year</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">{liveData.academicYear}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Branch</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">{liveData.branch}</p>
            </div>
          </div>
        </div>
      </section>

      <SummaryCards cards={liveData.summaryCards} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.95fr)] xl:items-stretch">
        <MonthlyCollectionChart data={liveData.monthlyCollections} />
        <PaymentStatusChart data={liveData.paymentStatus} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]">
        <RecentPaymentsPanel items={liveData.recentPayments} />
        <PendingApprovalsPanel items={liveData.pendingApprovals} />
      </div>

      <FinancialAttentionPanel items={liveData.financialAttention} />
    </div>
  );
}

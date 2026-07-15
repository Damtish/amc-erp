"use client";

import { formatBirr, formatCount } from "@/lib/format";
import type { ImportBatchResult, ImportValidationSummary } from "@/types/imports";

type ImportSummaryProps = {
  blockingReasons: string[];
  reconciliationStatus: ImportBatchResult["reconciliationStatus"];
  summary: ImportValidationSummary;
  warningsAcknowledged: boolean;
};

const toneByStatus: Record<ImportSummaryProps["reconciliationStatus"], string> = {
  "Import Blocked": "border-rose-200 bg-rose-50 text-rose-900",
  "Ready to Reconcile": "border-amber-200 bg-amber-50 text-amber-900",
  "Ready to Submit": "border-emerald-200 bg-emerald-50 text-emerald-900",
  "Review Required": "border-amber-200 bg-amber-50 text-amber-900",
};

function SummaryTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
    </div>
  );
}

function statusDescription(status: ImportSummaryProps["reconciliationStatus"]) {
  if (status === "Import Blocked") {
    return "Blocking errors must be resolved before the batch can proceed.";
  }

  if (status === "Review Required") {
    return "Review the warning summary before acknowledging the rows.";
  }

  if (status === "Ready to Reconcile") {
    return "Warnings are acknowledged. Confirm reconciliation to continue.";
  }

  return "The batch is ready for Finance submission.";
}

export function ImportSummary({
  blockingReasons,
  reconciliationStatus,
  summary,
  warningsAcknowledged,
}: ImportSummaryProps) {
  const cleanRows = summary.validRows;

  return (
    <div className="space-y-4">
      <div className={`rounded-3xl border p-5 shadow-sm ${toneByStatus[reconciliationStatus]}`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
              Import Validation Summary
            </p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">{reconciliationStatus}</h3>
            <p className="mt-1 text-sm text-slate-600">{statusDescription(reconciliationStatus)}</p>
          </div>
          <div className="rounded-2xl border border-white/70 bg-white/70 px-4 py-3 text-sm font-medium text-slate-700">
            {reconciliationStatus === "Import Blocked"
              ? "Blocking issue found"
              : warningsAcknowledged
                ? "Warnings acknowledged"
                : reconciliationStatus === "Review Required"
                  ? "Warnings still need review"
                  : "Ready for reconciliation"}
          </div>
        </div>

        {blockingReasons.length ? (
          <ul className="mt-4 space-y-2 text-sm text-slate-700">
            {blockingReasons.map((reason) => (
              <li key={reason} className="rounded-2xl border border-white/70 bg-white/70 px-4 py-3">
                {reason}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Source Rows" value={formatCount(summary.sourceRows)} tone="bg-white" />
        <SummaryTile label="Processed Rows" value={formatCount(summary.processedRows)} tone="bg-white" />
        <SummaryTile label="Importable Rows" value={formatCount(summary.importableRows)} tone="bg-white" />
        <SummaryTile label="Clean Rows" value={formatCount(cleanRows)} tone="bg-white" />
        <SummaryTile label="Warning Rows" value={formatCount(summary.warningRows)} tone="bg-white" />
        <SummaryTile label="Error Rows" value={formatCount(summary.errorRows)} tone="bg-white" />
        <SummaryTile label="Duplicate Rows" value={formatCount(summary.duplicateRows)} tone="bg-white" />
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 xl:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-700">Source Total</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {formatBirr(summary.sourceTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 xl:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700">Importable Total</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {formatBirr(summary.importableTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 xl:col-span-4">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Difference</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {formatBirr(summary.difference)}
          </p>
          <p className="mt-1 text-sm text-slate-600">The ideal reconciliation target is ETB 0.</p>
        </div>
      </div>
    </div>
  );
}

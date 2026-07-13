"use client";

import { formatBirr, formatCount } from "@/lib/format";
import type { ImportValidationSummary } from "@/types/imports";

type ImportSummaryProps = {
  blockingReasons: string[];
  reconciliationStatus: "Ready to Submit" | "Import Blocked";
  summary: ImportValidationSummary;
  warningsAcknowledged: boolean;
};

const toneByStatus: Record<ImportSummaryProps["reconciliationStatus"], string> = {
  "Import Blocked": "border-rose-200 bg-rose-50 text-rose-900",
  "Ready to Submit": "border-emerald-200 bg-emerald-50 text-emerald-900",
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

export function ImportSummary({
  blockingReasons,
  reconciliationStatus,
  summary,
  warningsAcknowledged,
}: ImportSummaryProps) {
  return (
    <div className="space-y-4">
      <div className={`rounded-3xl border p-5 shadow-sm ${toneByStatus[reconciliationStatus]}`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
              Import Validation Summary
            </p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">{reconciliationStatus}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Warnings must be acknowledged before submission. Blocking errors must be resolved first.
            </p>
          </div>
          <div className="rounded-2xl border border-white/70 bg-white/70 px-4 py-3 text-sm font-medium text-slate-700">
            {warningsAcknowledged ? "Warnings acknowledged" : "Warnings still need acknowledgment"}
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
        <SummaryTile label="Valid Rows" value={formatCount(summary.validRows)} tone="bg-white" />
        <SummaryTile label="Warning Rows" value={formatCount(summary.warningRows)} tone="bg-white" />
        <SummaryTile label="Error Rows" value={formatCount(summary.errorRows)} tone="bg-white" />
        <SummaryTile label="Duplicate Rows" value={formatCount(summary.duplicateRows)} tone="bg-white" />
        <SummaryTile label="Source Total" value={formatBirr(summary.sourceTotal)} tone="bg-white" />
        <SummaryTile label="Importable Total" value={formatBirr(summary.importableTotal)} tone="bg-white" />
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 xl:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-700">Difference</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {formatBirr(summary.difference)}
          </p>
          <p className="mt-1 text-sm text-slate-600">The ideal reconciliation target is ETB 0.</p>
        </div>
      </div>
    </div>
  );
}


"use client";

import { useMemo } from "react";

import { formatBirr } from "@/lib/format";
import type {
  ImportPreviewFilter,
  ImportRowStatus,
  PeriodicPaymentImportRow,
  PeriodicPaymentWarningCode,
} from "@/types/imports";

type ImportPreviewTableProps = {
  filter: ImportPreviewFilter;
  onFilterChange: (filter: ImportPreviewFilter) => void;
  onSelectRow: (row: PeriodicPaymentImportRow) => void;
  warningCategory?: PeriodicPaymentWarningCode | null;
  warningLabel?: string | null;
  onClearWarningCategory?: () => void;
  rows: PeriodicPaymentImportRow[];
};

const filters: ImportPreviewFilter[] = ["All", "Valid", "Warnings", "Errors", "Duplicates"];

const statusTone: Record<ImportRowStatus, string> = {
  Valid: "border-emerald-200 bg-emerald-50 text-emerald-800",
  Warning: "border-amber-200 bg-amber-50 text-amber-800",
  Error: "border-rose-200 bg-rose-50 text-rose-800",
  Duplicate: "border-slate-200 bg-slate-100 text-slate-800",
};

function matchesFilter(status: ImportRowStatus, filter: ImportPreviewFilter) {
  if (filter === "All") {
    return true;
  }

  if (filter === "Valid") {
    return status === "Valid";
  }

  if (filter === "Warnings") {
    return status === "Warning";
  }

  if (filter === "Errors") {
    return status === "Error";
  }

  if (filter === "Duplicates") {
    return status === "Duplicate";
  }

  return false;
}

function matchesWarningCategory(row: PeriodicPaymentImportRow, warningCategory?: PeriodicPaymentWarningCode | null) {
  if (!warningCategory) {
    return true;
  }

  return row.warningCodes.includes(warningCategory);
}

function FilterChip({
  active,
  label,
  onClick,
  count,
}: {
  active: boolean;
  count: number;
  label: ImportPreviewFilter;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
        active
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
          active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

export function ImportPreviewTable({
  filter,
  onFilterChange,
  onSelectRow,
  warningCategory,
  warningLabel,
  onClearWarningCategory,
  rows,
}: ImportPreviewTableProps) {
  const counts = useMemo(
    () => ({
      All: rows.length,
      Duplicates: rows.filter((row) => row.validationResult === "Duplicate").length,
      Errors: rows.filter((row) => row.validationResult === "Error").length,
      Valid: rows.filter((row) => row.validationResult === "Valid").length,
      Warnings: rows.filter((row) => row.validationResult === "Warning").length,
    }),
    [rows],
  );

  const visibleRows = useMemo(
    () => rows.filter((row) => matchesFilter(row.validationResult, filter) && matchesWarningCategory(row, warningCategory)),
    [filter, rows, warningCategory],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Preview</p>
          <h3 className="mt-2 text-xl font-semibold text-slate-950">Every source row stays visible</h3>
          <p className="mt-1 text-sm text-slate-600">
            The table can be filtered by validation result. Each row preserves raw values, normalized
            values, and the proposed destination mapping.
          </p>
        </div>
        <p className="text-sm text-slate-500">
          Showing {visibleRows.length} of {rows.length} rows
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((item) => (
          <FilterChip
            key={item}
            active={item === filter}
            count={counts[item]}
            label={item}
            onClick={() => onFilterChange(item)}
          />
        ))}
      </div>

      {warningCategory && warningLabel ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium">Focused warning: {warningLabel}</p>
          {onClearWarningCategory ? (
            <button
              type="button"
              onClick={onClearWarningCategory}
              className="inline-flex items-center justify-center rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Show all warnings
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        {visibleRows.length ? (
          <>
            <div className="hidden overflow-x-auto md:block">
          <table className="min-w-[1560px] divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                <th className="px-4 py-3">Source Row</th>
                <th className="px-4 py-3">Raw Student ID</th>
                <th className="px-4 py-3">Normalized Student ID</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Legacy Grade</th>
                <th className="px-4 py-3">Payment Period</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Student Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Validation Result</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {visibleRows.map((row) => (
                <tr key={`${row.sheetName}-${row.sourceRowNumber}`} className="text-sm text-slate-700">
                  <td className="px-4 py-4 font-semibold text-slate-900">{row.sourceRowNumber}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.raw.studentId}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.normalized.studentId}</td>
                  <td className="px-4 py-4">{row.raw.student}</td>
                  <td className="px-4 py-4">{row.legacyGrade}</td>
                  <td className="px-4 py-4">{row.normalized.paymentPeriod}</td>
                  <td className="px-4 py-4 font-semibold text-slate-950">
                    {row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}
                  </td>
                  <td className="px-4 py-4">{row.raw.feeCategory}</td>
                  <td className="px-4 py-4">{row.raw.sourceStatus}</td>
                  <td className="px-4 py-4">{row.normalized.date || row.raw.date}</td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusTone[row.validationResult]}`}
                    >
                      {row.validationResult}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="space-y-2">
                      <ul className="space-y-1 text-xs text-slate-600">
                        {row.notes.slice(0, 2).map((note, index) => (
                          <li key={`${note}-${index}`}>- {note}</li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => onSelectRow(row)}
                        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                      >
                        View details
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 p-4 md:hidden">
          {visibleRows.map((row) => (
            <article key={`${row.sheetName}-${row.sourceRowNumber}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Source Row {row.sourceRowNumber}</p>
                  <p className="text-xs text-slate-500">{row.raw.student}</p>
                </div>
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusTone[row.validationResult]}`}
                >
                  {row.validationResult}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Student ID</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-900">{row.normalized.studentId}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Payment Period</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.normalized.paymentPeriod}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Status</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.raw.sourceStatus}</dd>
                </div>
              </dl>

              <div className="mt-4 space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Notes</p>
                <ul className="space-y-1 text-sm text-slate-600">
                  {row.notes.length ? row.notes.map((note, index) => <li key={`${note}-${index}`}>- {note}</li>) : <li>- No validation notes.</li>}
                </ul>
                <button
                  type="button"
                  onClick={() => onSelectRow(row)}
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  View details
                </button>
              </div>
            </article>
          ))}
        </div>
          </>
        ) : (
          <div className="p-6">
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
              No rows are currently visible. Upload a file or change the filter to review rows here.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

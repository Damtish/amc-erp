import { formatBirr, formatCount } from "@/lib/format";
import type { LegacyDailyReceivedPaymentsImportParseResult, LegacyDailyReceivedPaymentsImportRow } from "@/types/received-transactions";

function SummaryTile({
  label,
  value,
  tone = "bg-white",
}: {
  label: string;
  tone?: string;
  value: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 p-4 shadow-sm ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
    </div>
  );
}

function toneForClassification(classification: LegacyDailyReceivedPaymentsImportRow["classification"]) {
  switch (classification) {
    case "Already Imported":
      return "border-slate-200 bg-slate-100 text-slate-800";
    case "Potential Duplicate":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "Reference Conflict":
    case "Error":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "Unmatched Student":
      return "border-sky-200 bg-sky-50 text-sky-800";
    default:
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
}

function toneForMatch(matchResult: LegacyDailyReceivedPaymentsImportRow["studentMatchResult"]) {
  switch (matchResult) {
    case "Matched Student":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "Student Identity Conflict":
      return "border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function formatWorkflowLabel(result: LegacyDailyReceivedPaymentsImportParseResult["summary"]) {
  if (result.errorRows > 0) {
    return "Import blocked";
  }

  if (result.warningRows > 0 || result.reviewRequiredTotal > 0) {
    return "Review required";
  }

  return "Ready to submit";
}

export function DailyReceivedPaymentsSection({
  result,
}: {
  result: LegacyDailyReceivedPaymentsImportParseResult;
}) {
  const { summary } = result;
  const statusLabel = formatWorkflowLabel(summary);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
            Legacy Daily Received Payments Import
          </p>
          <h3 className="mt-2 text-xl font-semibold text-slate-950">
            Daily received-payment workbook recognized and processed
          </h3>
          <p className="mt-2 text-sm text-slate-600">
            The parser preserves raw values, normalized values, matching status, and row-level classification.
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          {statusLabel}
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Source Rows" value={formatCount(summary.sourceRows)} />
        <SummaryTile label="Processed Rows" value={formatCount(summary.processedRows)} />
        <SummaryTile label="Unique Students" value={formatCount(summary.uniqueStudentIds)} />
        <SummaryTile label="Matched Students" value={formatCount(summary.matchedStudentRows)} />
        <SummaryTile label="New Transactions" value={formatCount(summary.newRows)} tone="bg-emerald-50" />
        <SummaryTile label="Already Imported" value={formatCount(summary.alreadyImportedRows)} />
        <SummaryTile label="Potential Duplicates" value={formatCount(summary.potentialDuplicateRows)} tone="bg-amber-50" />
        <SummaryTile label="Reference Conflicts" value={formatCount(summary.referenceConflictRows)} tone="bg-rose-50" />
        <SummaryTile label="Unmatched Students" value={formatCount(summary.unmatchedStudentRows)} tone="bg-sky-50" />
        <SummaryTile label="Warning Rows" value={formatCount(summary.warningRows)} />
        <SummaryTile label="Error Rows" value={formatCount(summary.errorRows)} />
        <SummaryTile label="Source Total" value={formatBirr(summary.sourceTotal)} tone="bg-amber-50" />
        <SummaryTile label="New Transaction Total" value={formatBirr(summary.newTotal)} tone="bg-emerald-50" />
        <SummaryTile label="Already Imported Total" value={formatBirr(summary.alreadyImportedTotal)} />
        <SummaryTile label="Review-Required Total" value={formatBirr(summary.reviewRequiredTotal)} tone="bg-sky-50" />
        <SummaryTile label="Difference" value={formatBirr(summary.difference)} tone="bg-slate-50" />
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Reference review</p>
          <div className="mt-3 grid gap-2 text-sm text-slate-700">
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Unique transaction refs</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.uniqueTransactionReferences)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Unique merchant refs</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.uniqueMerchantReferences)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Missing reference rows</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.missingReferenceRows)}</span>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Payment-date range</p>
          <div className="mt-3 grid gap-2 text-sm text-slate-700">
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Start</span>
              <span className="font-semibold text-slate-950">{summary.paymentDateRangeStart || "-"}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>End</span>
              <span className="font-semibold text-slate-950">{summary.paymentDateRangeEnd || "-"}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Missing Bills</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.missingBillsRows)}</span>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Workflow totals</p>
          <div className="mt-3 grid gap-2 text-sm text-slate-700">
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Importable rows</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.importableRows)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Importable total</span>
              <span className="font-semibold text-slate-950">{formatBirr(summary.importableTotal)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <span>Raw RegisteredOn missing</span>
              <span className="font-semibold text-slate-950">{formatCount(summary.rawRegisteredOnMissingRows)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-[2080px] divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                <th className="px-4 py-3">Source Row</th>
                <th className="px-4 py-3">Raw Student ID</th>
                <th className="px-4 py-3">Normalized Student ID</th>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Raw Bills</th>
                <th className="px-4 py-3">Payment Period</th>
                <th className="px-4 py-3">Academic Year</th>
                <th className="px-4 py-3">Historical Grade</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Raw Status</th>
                <th className="px-4 py-3">Normalized Status</th>
                <th className="px-4 py-3">Transaction Reference</th>
                <th className="px-4 py-3">Merchant Reference</th>
                <th className="px-4 py-3">Paid Date</th>
                <th className="px-4 py-3">Student Match</th>
                <th className="px-4 py-3">Transaction Classification</th>
                <th className="px-4 py-3">Validation Result</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {result.rows.map((row) => (
                <tr key={`${row.sourceRowNumber}-${row.duplicateKey}`} className="text-sm text-slate-700">
                  <td className="px-4 py-4 font-semibold text-slate-950">{row.sourceRowNumber}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.raw.studentId || "-"}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.normalized.studentId || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.name || "-"}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.raw.Bills || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.paymentPeriod || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.academicYear || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.historicalGrade || "-"}</td>
                  <td className="px-4 py-4 font-semibold text-slate-950">
                    {row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}
                  </td>
                  <td className="px-4 py-4">{row.raw.paymentStatus || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.paymentStatus || "-"}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.normalized.reference || "-"}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-700">{row.normalized.merchantReference || "-"}</td>
                  <td className="px-4 py-4">{row.normalized.paidOn || "-"}</td>
                  <td className="px-4 py-4">
                    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneForMatch(row.studentMatchResult)}`}>
                      {row.studentMatchResult}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneForClassification(row.classification)}`}>
                      {row.classification}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                        row.validationResult === "Error"
                          ? "border-rose-200 bg-rose-50 text-rose-800"
                          : row.validationResult === "Warning"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800"
                      }`}
                    >
                      {row.validationResult}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <ul className="space-y-1 text-xs text-slate-600">
                      {row.notes.length ? row.notes.slice(0, 4).map((note, index) => <li key={`${note}-${index}`}>- {note}</li>) : <li>- No notes.</li>}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 p-4 lg:hidden">
          {result.rows.map((row) => (
            <article key={`${row.sourceRowNumber}-${row.duplicateKey}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Source Row {row.sourceRowNumber}</p>
                  <p className="text-xs text-slate-500">{row.normalized.name || "-"}</p>
                </div>
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                    row.validationResult === "Error"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : row.validationResult === "Warning"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {row.validationResult}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Raw Student ID</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-900">{row.raw.studentId || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Normalized Student ID</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-900">{row.normalized.studentId || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Payment Period</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.normalized.paymentPeriod || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Academic Year</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.normalized.academicYear || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Classification</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.classification}</dd>
                </div>
              </dl>

              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneForMatch(row.studentMatchResult)}`}>
                    {row.studentMatchResult}
                  </span>
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                      row.validationResult === "Error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : row.validationResult === "Warning"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {row.validationResult}
                  </span>
                </div>

                <div className="rounded-xl border border-white/70 bg-white p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Notes</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-600">
                    {row.notes.length ? row.notes.map((note, index) => <li key={`${note}-${index}`}>- {note}</li>) : <li>- No notes.</li>}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

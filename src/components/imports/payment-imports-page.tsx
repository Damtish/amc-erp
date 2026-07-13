"use client";

import { useEffect, useMemo, useState } from "react";

import { useFinanceShell } from "@/components/layout/finance-shell-context";
import { FileUpload } from "@/components/imports/file-upload";
import { ImportPreviewTable } from "@/components/imports/import-preview-table";
import { ImportSummary } from "@/components/imports/import-summary";
import { formatBirr, formatCount } from "@/lib/format";
import { createImportReconciliationReportBlob, createPeriodicPaymentTemplateBlob, buildReconciliationReportFileName, formatImportReportDateTime } from "@/lib/imports/export-reconciliation-report";
import { buildImportAuditEvent, buildImportBatchId, buildImportBatchResult, buildSubmissionRecord } from "@/lib/imports/reconcile-import";
import { parsePeriodicPaymentImport, getPeriodicPaymentImportTemplateHeaders } from "@/lib/imports/periodic-payment-parser";
import type {
  ImportAuditEvent,
  ImportBatchResult,
  ImportBatchSubmissionRecord,
  ImportFileInfo,
  ImportPreviewFilter,
  PeriodicPaymentImportRow,
} from "@/types/imports";

const maxFileSizeLabel = "10 MB";
type PendingFileInfo = {
  fileName: string;
  fileSize: number;
};

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

type WorkflowStep = "Upload" | "Validate" | "Review" | "Reconcile" | "Submit";

function formatWorkflowStatus(step: WorkflowStep, status: string) {
  return { step, status };
}

function RowDetailValue({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-1 break-words font-medium text-slate-950">{value}</p>
    </div>
  );
}

export function PaymentImportsPage() {
  const { generatedBy, userRole } = useFinanceShell();
  const [fileInfo, setFileInfo] = useState<ImportFileInfo | null>(null);
  const [pendingFileInfo, setPendingFileInfo] = useState<PendingFileInfo | null>(null);
  const [rows, setRows] = useState<PeriodicPaymentImportRow[]>([]);
  const [parserWarnings, setParserWarnings] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewFilter, setPreviewFilter] = useState<ImportPreviewFilter>("All");
  const [warningsAcknowledged, setWarningsAcknowledged] = useState(false);
  const [currentBatchId, setCurrentBatchId] = useState("");
  const [selectedRow, setSelectedRow] = useState<PeriodicPaymentImportRow | null>(null);
  const [submittedBatch, setSubmittedBatch] = useState<ImportBatchSubmissionRecord | null>(null);
  const [auditEvent, setAuditEvent] = useState<ImportAuditEvent | null>(null);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedRow(null);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  const currentBatch = useMemo<ImportBatchResult | null>(() => {
    if (!fileInfo || !currentBatchId) {
      return null;
    }

    return buildImportBatchResult({
      batchId: currentBatchId,
      fileInfo,
      rows,
      warningsAcknowledged,
    });
  }, [currentBatchId, fileInfo, rows, warningsAcknowledged]);

  const summary = currentBatch?.summary ?? {
    blockingRows: 0,
    difference: 0,
    duplicateRows: 0,
    errorRows: 0,
    importableRows: 0,
    importableTotal: 0,
    missingRows: 0,
    processedRows: 0,
    sourceRows: 0,
    sourceTotal: 0,
    validRows: 0,
    warningRows: 0,
  };
  const blockingReasons = currentBatch?.blockingReasons ?? [];
  const reconciliationStatus = currentBatch?.reconciliationStatus ?? "Import Blocked";
  const validationNotes = [...parserWarnings, ...blockingReasons];
  const hasSelectedFile = Boolean(fileInfo || pendingFileInfo);
  const hasProcessedFile = Boolean(fileInfo && !isProcessing);
  const workflowState = useMemo(() => {
    if (isProcessing) {
      return formatWorkflowStatus("Validate", "Reading workbook");
    }

    if (!hasSelectedFile) {
      return formatWorkflowStatus("Upload", "Waiting for file");
    }

    if (!fileInfo || !currentBatch) {
      if (pendingFileInfo && parserWarnings.length > 0 && !isProcessing) {
        return formatWorkflowStatus("Validate", "Import blocked");
      }

      return formatWorkflowStatus("Validate", "Reading workbook");
    }

    if (currentBatch.summary.errorRows > 0 || blockingReasons.length > 0) {
      return formatWorkflowStatus("Validate", "Import blocked");
    }

    if (currentBatch.summary.difference !== 0) {
      return formatWorkflowStatus("Reconcile", "Reconcile required");
    }

    if (currentBatch.summary.warningRows > 0 || parserWarnings.length > 0) {
      return formatWorkflowStatus("Review", "Review required");
    }

    if (currentBatch.reconciliationStatus === "Ready to Submit" && warningsAcknowledged) {
      return formatWorkflowStatus("Submit", "Ready to submit");
    }

    if (currentBatch.reconciliationStatus === "Ready to Submit") {
      return formatWorkflowStatus("Submit", "Validation complete");
    }

    return formatWorkflowStatus("Submit", "Validation complete");
  }, [
    blockingReasons.length,
    currentBatch,
    fileInfo,
    hasSelectedFile,
    isProcessing,
    parserWarnings.length,
    pendingFileInfo,
    warningsAcknowledged,
  ]);

  function resetState() {
    setFileInfo(null);
    setPendingFileInfo(null);
    setRows([]);
    setParserWarnings([]);
    setWarningsAcknowledged(false);
    setCurrentBatchId("");
    setPreviewFilter("All");
    setSelectedRow(null);
    setSubmittedBatch(null);
    setAuditEvent(null);
  }

  async function handleFileSelected(file: File) {
    setPendingFileInfo({ fileName: file.name, fileSize: file.size });
    setIsProcessing(true);
    setSubmittedBatch(null);
    setAuditEvent(null);
    setWarningsAcknowledged(false);
    setPreviewFilter("All");
    setSelectedRow(null);

    try {
      const parsed = await parsePeriodicPaymentImport(file);
      const nextBatchId = buildImportBatchId();
      setCurrentBatchId(nextBatchId);
      setFileInfo(parsed.fileInfo);
      setRows(parsed.rows);
      setParserWarnings(parsed.warnings);
    } catch {
      setFileInfo(null);
      setRows([]);
      setParserWarnings(["The source file could not be read. Please upload a supported workbook or CSV file."]);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleDownloadTemplate() {
    const blob = createPeriodicPaymentTemplateBlob();
    downloadBlob(blob, "AMC_Periodic_Payment_Template.xlsx");
  }

  function handleDownloadReconciliationReport() {
    if (!currentBatch) {
      return;
    }

    const blob = createImportReconciliationReportBlob(currentBatch);
    const fileName = buildReconciliationReportFileName(fileInfo?.fileName ?? "AMC_Finance_Import.xlsx");
    downloadBlob(blob, fileName);
  }

  function handleSubmitBatch() {
    if (!currentBatch || currentBatch.reconciliationStatus !== "Ready to Submit") {
      return;
    }

    const submittedAt = formatImportReportDateTime(new Date());
    const submission = buildSubmissionRecord({
      batchId: currentBatch.batchId,
      fileName: currentBatch.fileInfo.fileName,
      importProfile: currentBatch.fileInfo.importProfile,
      recordCount: currentBatch.summary.importableRows,
      submittedAt,
      submittedBy: generatedBy,
      totalAmount: currentBatch.summary.importableTotal,
    });
    const event = buildImportAuditEvent({
      acceptedRowCount: currentBatch.summary.importableRows,
      batchId: currentBatch.batchId,
      checksum: currentBatch.fileInfo.checksum,
      duplicateCount: currentBatch.summary.duplicateRows,
      errorCount: currentBatch.summary.errorRows,
      importProfile: currentBatch.fileInfo.importProfile,
      importTotal: currentBatch.summary.importableTotal,
      originalFileName: currentBatch.fileInfo.fileName,
      sourceRowCount: currentBatch.summary.sourceRows,
      sourceTotal: currentBatch.summary.sourceTotal,
      submissionStatus: "Submitted",
      timestamp: submittedAt,
      uploader: userRole,
      warningCount: currentBatch.summary.warningRows,
    });

    setSubmittedBatch(submission);
    setAuditEvent(event);
  }

  const canSubmit = Boolean(currentBatch && currentBatch.reconciliationStatus === "Ready to Submit");
  const canDownloadReconciliationReport = Boolean(currentBatch);
  const canShowSubmissionControls = Boolean(fileInfo);

  return (
    <div className="space-y-6">
      <FileUpload
        fileInfo={fileInfo}
        isProcessing={isProcessing}
        maxFileSizeLabel={maxFileSizeLabel}
        pendingFileInfo={pendingFileInfo}
        onDownloadTemplate={handleDownloadTemplate}
        onFileSelected={handleFileSelected}
        onRemoveFile={resetState}
      />

      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700" role="status" aria-live="polite">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <p className="font-semibold text-slate-950">{workflowState.status}</p>
          <p className="text-slate-600">
            {hasSelectedFile ? "Upload step complete. Validation and review sections remain hidden until processing finishes." : "Upload an approved source file to begin validation."}
          </p>
        </div>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {(["Upload", "Validate", "Review", "Reconcile", "Submit"] as WorkflowStep[]).map((step, index) => {
            const isActive = workflowState.step === step;
            const isComplete = hasProcessedFile && index < (["Upload", "Validate", "Review", "Reconcile", "Submit"] as WorkflowStep[]).indexOf(workflowState.step);

            return (
              <div
                key={step}
                className={`rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                  isActive
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : isComplete
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <span className="block text-base">{`${index + 1}. ${step}`}</span>
              </div>
            );
          })}
        </div>
      </section>

      {!hasSelectedFile ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Upload an approved source file to begin validation.
        </div>
      ) : null}

      {hasProcessedFile ? (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Selected File Information
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Workbook details and detected profile</h3>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Selected file</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.fileName}</p>
                <p className="mt-1 text-sm text-slate-500">{fileInfo ? formatFileSize(fileInfo.fileSize) : "-"}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Detected workbook type</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.detectedFormat}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Import profile</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.importProfile}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Parsing status</p>
                <p className="mt-1 font-semibold text-slate-950">{workflowState.status}</p>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <ImportSummary
              blockingReasons={blockingReasons}
              reconciliationStatus={reconciliationStatus}
              summary={summary}
              warningsAcknowledged={warningsAcknowledged}
            />

            <div className="mt-5 border-t border-slate-200 pt-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Validation Notes</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-950">Validation notes and parser warnings</h3>
                </div>
                <span className="text-sm text-slate-500">
                  {formatCount(validationNotes.length)} note{validationNotes.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="mt-4 grid gap-3">
                {validationNotes.length ? (
                  validationNotes.map((note) => (
                    <div key={note} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                      {note}
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    No validation notes yet.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Column Mapping</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Detected workbook mapping</h3>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <ul className="space-y-2 text-sm text-slate-700">
                {fileInfo?.headerMapping
                  ? getPeriodicPaymentImportTemplateHeaders().map((column) => (
                      <li key={column} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
                        <span className="font-medium text-slate-900">{column}</span>
                        <span className="text-slate-600">{fileInfo.headerMapping?.[column] ?? "Unmapped"}</span>
                      </li>
                    ))
                  : ["Waiting for a matching workbook."].map((note) => (
                      <li key={note} className="rounded-xl bg-white px-4 py-3 shadow-sm">
                        {note}
                      </li>
                    ))}
              </ul>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Preview</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Complete source row preview</h3>
              </div>
            </div>

            <div className="mt-5">
              <ImportPreviewTable
                filter={previewFilter}
                onFilterChange={setPreviewFilter}
                onSelectRow={setSelectedRow}
                rows={rows}
              />
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Reconciliation</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Batch totals and submission readiness</h3>
              </div>
              <button
                type="button"
                onClick={handleDownloadReconciliationReport}
                disabled={!canDownloadReconciliationReport}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Download Reconciliation Report
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-amber-700">Source total</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.sourceTotal)}</p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-emerald-700">Importable total</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.importableTotal)}</p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:col-span-2">
                <p className="text-xs uppercase tracking-[0.22em] text-rose-700">Difference</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.difference)}</p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              {reconciliationStatus === "Ready to Submit"
                ? "Ready to submit. Warnings must still be acknowledged before the batch can be posted."
                : "Reconciliation remains incomplete until the batch totals align."}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Submit Import Batch</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Atomic batch submission</h3>
              </div>
              <span className="text-sm text-slate-500">
                {currentBatch ? `${formatCount(currentBatch.summary.importableRows)} accepted rows` : "No batch loaded"}
              </span>
            </div>

            {canShowSubmissionControls ? (
              submittedBatch ? (
                <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-semibold text-emerald-900">Submission recorded</p>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Batch ID</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.batchId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Filename</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.fileName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Import profile</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.importProfile}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Status</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.status}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Record count</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{formatCount(submittedBatch.recordCount)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Total amount</dt>
                      <dd className="mt-1 font-semibold text-slate-950">{formatBirr(submittedBatch.totalAmount)}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Submitted by / time</dt>
                      <dd className="mt-1 font-semibold text-slate-950">
                        {submittedBatch.submittedBy} | {submittedBatch.submittedAt}
                      </dd>
                    </div>
                  </dl>
                  {auditEvent ? (
                    <p className="mt-4 text-sm text-emerald-900">
                      Prototype audit event prepared for later audit logging.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  Complete validation and reconciliation before submission.
                </div>
              )
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                Complete validation and reconciliation before submission.
              </div>
            )}

            {currentBatch && currentBatch.reconciliationStatus === "Ready to Submit" ? (
              <label className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={warningsAcknowledged}
                  onChange={(event) => setWarningsAcknowledged(event.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-950 focus-visible:ring-2 focus-visible:ring-amber-300/70"
                />
                <span>I confirm that the source row count and monetary totals reconcile.</span>
              </label>
            ) : null}

            {currentBatch && currentBatch.reconciliationStatus === "Ready to Submit" ? (
              <button
                type="button"
                onClick={handleSubmitBatch}
                disabled={!canSubmit}
                className="mt-4 inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Submit Import Batch
              </button>
            ) : null}
          </section>
        </>
      ) : null}

      {selectedRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="presentation"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={`Import row ${selectedRow.sourceRowNumber} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Details</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">
                  Source Row {selectedRow.sourceRowNumber}
                </h3>
                <p className="mt-1 text-sm text-slate-500">{selectedRow.sheetName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <RowDetailValue label="Raw Student ID" value={selectedRow.raw.studentId} />
              <RowDetailValue label="Normalized Student ID" value={selectedRow.normalized.studentId} />
              <RowDetailValue label="Student" value={selectedRow.raw.student} />
              <RowDetailValue label="Legacy Grade" value={selectedRow.legacyGrade || "-"} />
              <RowDetailValue label="Payment Period" value={selectedRow.normalized.paymentPeriod} />
              <RowDetailValue
                label="Amount"
                value={selectedRow.normalized.amount === null ? "-" : formatBirr(selectedRow.normalized.amount)}
              />
              <RowDetailValue label="Student Category" value={selectedRow.raw.feeCategory} />
              <RowDetailValue label="Status" value={selectedRow.raw.sourceStatus} />
              <RowDetailValue label="Date" value={selectedRow.normalized.date || selectedRow.raw.date || "-"} />
              <RowDetailValue label="Validation Result" value={selectedRow.validationResult} />
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Raw values</p>
                <dl className="mt-3 grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Phone</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.raw.phone || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount text</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.amountText || "-"}</dd>
                  </div>
                </dl>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Normalized values</p>
                <dl className="mt-3 grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Student name</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.studentName || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Source status</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.sourceStatus || "-"}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Validation messages</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-700">
                  {selectedRow.validationMessages.length ? (
                    selectedRow.validationMessages.map((message, index) => <li key={`${message}-${index}`}>- {message}</li>)
                  ) : (
                    <li>- No validation messages.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                  Proposed destination fields
                </p>
                <dl className="mt-3 space-y-3 text-sm">
                  {selectedRow.proposedDestinationFields.map((field) => (
                    <div key={field.label}>
                      <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">{field.label}</dt>
                      <dd className="mt-1 font-medium text-slate-900">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

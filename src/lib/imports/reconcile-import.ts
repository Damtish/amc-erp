import type {
  ImportFileInfo,
  ImportAuditEvent,
  ImportBatchResult,
  ImportBatchSubmissionRecord,
  ImportProfileName,
  PeriodicPaymentImportRow,
} from "@/types/imports";
import {
  buildPrototypeDuplicateFingerprintSet,
  buildPeriodicPaymentWarningSummary,
  getImportBlockingReasons,
  reconcilePeriodicPaymentRows,
} from "@/lib/imports/periodic-payment-validator";

export function buildImportBatchId() {
  return `IMP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export function buildImportAuditEvent(
  input: Omit<ImportAuditEvent, "batchId" | "checksum" | "timestamp"> & {
    batchId: string;
    checksum: string;
    timestamp: string;
  },
): ImportAuditEvent {
  return input;
}

export function buildImportBatchResult({
  batchId,
  fileInfo,
  rows,
  reconciliationConfirmed,
  warningsAcknowledged,
}: {
  batchId: string;
  fileInfo: ImportFileInfo;
  rows: PeriodicPaymentImportRow[];
  reconciliationConfirmed: boolean;
  warningsAcknowledged: boolean;
}): ImportBatchResult {
  const summary = reconcilePeriodicPaymentRows(rows);
  const blockingReasons = getImportBlockingReasons(summary, fileInfo.importProfile);
  const warningSummary = buildPeriodicPaymentWarningSummary(rows);
  let reconciliationStatus: ImportBatchResult["reconciliationStatus"] = "Ready to Reconcile";

  if (blockingReasons.length) {
    reconciliationStatus = "Import Blocked";
  } else if (summary.warningRows > 0 && !warningsAcknowledged) {
    reconciliationStatus = "Review Required";
  } else if (!reconciliationConfirmed) {
    reconciliationStatus = "Ready to Reconcile";
  } else {
    reconciliationStatus = "Ready to Submit";
  }

  return {
    batchId,
    blockingReasons,
    fileInfo,
    reconciliationStatus,
    rows,
    reconciliationConfirmed,
    warningSummary,
    summary,
    warningsAcknowledged,
  };
}

export function buildSubmissionRecord(input: {
  batchId: string;
  fileName: string;
  importProfile: ImportProfileName;
  recordCount: number;
  submittedAt: string;
  submittedBy: string;
  totalAmount: number;
}): ImportBatchSubmissionRecord {
  return {
    ...input,
    status: "Awaiting Finance Approval",
  };
}

export const prototypeImportDuplicateFingerprints = buildPrototypeDuplicateFingerprintSet();

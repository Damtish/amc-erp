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
  warningsAcknowledged,
}: {
  batchId: string;
  fileInfo: ImportFileInfo;
  rows: PeriodicPaymentImportRow[];
  warningsAcknowledged: boolean;
}): ImportBatchResult {
  const summary = reconcilePeriodicPaymentRows(rows);
  const blockingReasons = getImportBlockingReasons(summary, fileInfo.importProfile, warningsAcknowledged);
  const reconciliationStatus = blockingReasons.length ? "Import Blocked" : "Ready to Submit";

  return {
    batchId,
    blockingReasons,
    fileInfo,
    reconciliationStatus,
    rows,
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

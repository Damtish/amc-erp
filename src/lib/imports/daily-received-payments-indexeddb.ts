"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import { openPrototypeIndexedDatabase, prototypeIndexedDbStoreNames } from "@/lib/imports/prototype-indexeddb-schema";
import { buildPrototypeDailyReceivedPaymentsExecutiveReport } from "@/lib/imports/daily-received-payments-report";
import { seedLegacyDailyReceivedPaymentsImportHistory } from "@/lib/imports/legacy-daily-received-payments-import";
import { loadPrototypeFinanceStudentDetailsFromIndexedDb } from "@/lib/imports/student-master-indexeddb";
import type {
  LegacyDailyReceivedPaymentAllocationRecord,
  LegacyDailyReceivedPaymentBatchOutcome,
  LegacyDailyReceivedPaymentBatchRecord,
  LegacyDailyReceivedPaymentIssueRecord,
  LegacyDailyReceivedPaymentRecord,
  LegacyDailyReceivedPaymentPostingStatus,
  LegacyDailyReceivedPaymentsImportMode,
  LegacyDailyReceivedPaymentsImportParseResult,
  LegacyDailyReceivedPaymentsImportSignature,
} from "@/types/received-transactions";

export const legacyDailyReceivedPaymentsImportModeName = "Daily Received-Payment Import" as const;
export const historicalReceivedPaymentMigrationModeName = "Historical Received-Payment Migration" as const;

type DailyReceivedPaymentsRuntimeState = {
  currentBatchSummary: LegacyDailyReceivedPaymentBatchRecord | null;
  error: string | null;
  initialized: boolean;
  lastUpdatedVersion: number;
  loading: boolean;
  posting: boolean;
  postingProcessed: number;
  postingStep: string | null;
  postingTotal: number;
  postedBatchCount: number;
  postedPaymentCount: number;
  warning: string | null;
};

type PaymentHistoryRow = LegacyDailyReceivedPaymentRecord;

type DailyReceivedPaymentsIssueResolutionRecord = {
  action: "Excluded from payment posting" | "Corrected amount";
  correctedAmount: number | null;
  originalAmount: number | null;
  reason: string;
  reviewer: string;
  resolvedAt: string;
  rowKey: string;
  sourceRowNumber: number;
  studentId: string;
  studentName: string;
  transactionReference: string;
  merchantReference: string;
  paymentDate: string;
};

type DailyHistorySnapshotEntry = {
  batchKeys: string[];
  compositeKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  fingerprintKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  merchantReferenceKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  transactionReferenceKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  fullLineFingerprintKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
};

const dailyReceivedPaymentsServerSnapshot: DailyReceivedPaymentsRuntimeState = {
  currentBatchSummary: null,
  error: null,
  initialized: false,
  lastUpdatedVersion: 0,
  loading: false,
  posting: false,
  postingProcessed: 0,
  postingStep: null,
  postingTotal: 0,
  postedBatchCount: 0,
  postedPaymentCount: 0,
  warning: null,
};

const dailyReceivedPaymentsRuntimeListeners = new Set<() => void>();
let dailyReceivedPaymentsRuntimeState = dailyReceivedPaymentsServerSnapshot;
let dailyReceivedPaymentsDatabasePromise: Promise<IDBDatabase> | null = null;
let dailyReceivedPaymentsInitializationPromise: Promise<void> | null = null;
let dailyReceivedPaymentsStorageListenerAttached = false;

function emitDailyReceivedPaymentsRuntimeState(nextState: DailyReceivedPaymentsRuntimeState) {
  if (JSON.stringify(nextState) === JSON.stringify(dailyReceivedPaymentsRuntimeState)) {
    return;
  }

  dailyReceivedPaymentsRuntimeState = nextState;
  dailyReceivedPaymentsRuntimeListeners.forEach((listener) => listener());
}

function patchDailyReceivedPaymentsRuntimeState(patch: Partial<DailyReceivedPaymentsRuntimeState>) {
  emitDailyReceivedPaymentsRuntimeState({
    ...dailyReceivedPaymentsRuntimeState,
    ...patch,
  });
}

function getDailyReceivedPaymentsRuntimeSnapshot() {
  return dailyReceivedPaymentsRuntimeState;
}

function getDailyReceivedPaymentsRuntimeServerSnapshot() {
  return dailyReceivedPaymentsServerSnapshot;
}

function subscribeDailyReceivedPaymentsRuntime(listener: () => void) {
  dailyReceivedPaymentsRuntimeListeners.add(listener);

  return () => {
    dailyReceivedPaymentsRuntimeListeners.delete(listener);
  };
}

function requestToPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}

function openDailyReceivedPaymentsDatabase() {
  if (dailyReceivedPaymentsDatabasePromise) {
    return dailyReceivedPaymentsDatabasePromise;
  }

  dailyReceivedPaymentsDatabasePromise = openPrototypeIndexedDatabase();
  return dailyReceivedPaymentsDatabasePromise;
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function formatAmountText(value: number | null) {
  if (value === null) {
    return "";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function normalizeReferenceKey(value: string) {
  return normalizeText(value).toUpperCase();
}

function normalizeStudentNameKey(value: string) {
  return normalizeText(value).toLowerCase();
}

function normalizeBillsKey(period: string, academicYear: string) {
  return [normalizeText(period), normalizeText(academicYear)].join("|");
}

function normalizePaidOnKey(value: string) {
  return normalizeText(value);
}

function createHistoryKey(checksum: string, signature: LegacyDailyReceivedPaymentsImportSignature) {
  const referenceKey = signature.reference || signature.merchantReference || signature.compositeDuplicateKey || signature.fullLineFingerprint;
  return [checksum, referenceKey].join("|");
}

function createFingerprintKey(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
    signature.reference,
    signature.merchantReference,
    signature.paymentStatus.toLowerCase(),
    signature.historicalGrade.toLowerCase(),
  ].join("|");
}

function createCompositeDuplicateKey(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
  ].join("|");
}

function createFullLineFingerprint(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
    signature.reference,
    signature.merchantReference,
    signature.paymentStatus.toLowerCase(),
    signature.historicalGrade.toLowerCase(),
  ].join("|");
}

function sameSignature(left: LegacyDailyReceivedPaymentsImportSignature, right: LegacyDailyReceivedPaymentsImportSignature) {
  return (
    left.academicYear === right.academicYear &&
    left.amountText === right.amountText &&
    left.billsPeriod === right.billsPeriod &&
    left.compositeDuplicateKey === right.compositeDuplicateKey &&
    left.fullLineFingerprint === right.fullLineFingerprint &&
    left.historicalGrade === right.historicalGrade &&
    left.merchantReference === right.merchantReference &&
    left.normalizedBills === right.normalizedBills &&
    left.paidOn === right.paidOn &&
    left.paidOnCanonical === right.paidOnCanonical &&
    left.paymentStatus === right.paymentStatus &&
    left.reference === right.reference &&
    left.studentId === right.studentId &&
    left.studentName === right.studentName
  );
}

function signatureFromPaymentRecord(record: PaymentHistoryRow): LegacyDailyReceivedPaymentsImportSignature {
  return {
    academicYear: record.normalized.academicYear,
    amountText: record.amountText,
    billsPeriod: record.paymentPeriod,
    compositeDuplicateKey: record.compositeDuplicateKey,
    fullLineFingerprint: record.fullLineFingerprint,
    normalizedBills: record.normalizedBills,
    historicalGrade: record.historicalGrade,
    merchantReference: record.merchantReference,
    paidOnCanonical: record.paidOn,
    paidOn: record.paidOn,
    paymentStatus: record.normalizedPaymentStatus,
    reference: normalizeReferenceKey(record.transactionReference),
    studentId: record.normalizedStudentId,
    studentName: normalizeStudentNameKey(record.normalizedStudentName || record.normalized.name || record.raw.name),
  };
}

function createPaymentImportSourceRowKey(batchId: string, sourceRow: number) {
  return `${batchId}:${sourceRow}`;
}

function createAllocationId(batchId: string, sourceRow: number) {
  return `PAY-${batchId}-${sourceRow}`;
}

function buildHistorySnapshotFromPayments(records: PaymentHistoryRow[]): DailyHistorySnapshotEntry {
  const compositeKeys = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const transactionReferenceKeys = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const merchantReferenceKeys = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const fingerprintKeys = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const fullLineFingerprintKeys = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const batchKeys = new Set<string>();

  for (const record of records) {
    const signature = signatureFromPaymentRecord(record);
    const compositeKey = createCompositeDuplicateKey(signature);
    const fullLineFingerprint = createFullLineFingerprint(signature);
    compositeKeys.set(compositeKey, signature);
    fingerprintKeys.set(createFingerprintKey(signature), signature);
    fullLineFingerprintKeys.set(fullLineFingerprint, signature);

    if (signature.reference) {
      transactionReferenceKeys.set(signature.reference, signature);
    }

    if (signature.merchantReference) {
      merchantReferenceKeys.set(signature.merchantReference, signature);
    }

    batchKeys.add(createHistoryKey(record.fileChecksum, signature));
  }

  return {
    batchKeys: Array.from(batchKeys),
    compositeKeys: Array.from(compositeKeys.entries()),
    fingerprintKeys: Array.from(fingerprintKeys.entries()),
    merchantReferenceKeys: Array.from(merchantReferenceKeys.entries()),
    transactionReferenceKeys: Array.from(transactionReferenceKeys.entries()),
    fullLineFingerprintKeys: Array.from(fullLineFingerprintKeys.entries()),
  };
}

function signatureFromParsedDailyPaymentRow(row: LegacyDailyReceivedPaymentRecord | LegacyDailyReceivedPaymentsImportParseResult["rows"][number]) {
  const normalizedStudentName = normalizeStudentNameKey(row.normalized.name || row.raw.name || "");
  const normalizedBills = normalizeBillsKey(row.normalized.billsPeriod, row.normalized.academicYear);
  const signature: LegacyDailyReceivedPaymentsImportSignature = {
    academicYear: row.normalized.academicYear,
    amountText: row.normalized.amount === null ? "" : formatAmountText(row.normalized.amount),
    billsPeriod: row.normalized.billsPeriod,
    compositeDuplicateKey: "",
    fullLineFingerprint: "",
    historicalGrade: row.normalized.historicalGrade,
    merchantReference: normalizeReferenceKey(row.normalized.merchantReference),
    normalizedBills,
    paidOn: row.normalized.paidOn,
    paidOnCanonical: normalizePaidOnKey(row.normalized.paidOn),
    paymentStatus: row.normalized.paymentStatus,
    reference: normalizeReferenceKey(row.normalized.reference),
    studentId: row.normalized.studentId,
    studentName: normalizedStudentName,
  };

  signature.compositeDuplicateKey = createCompositeDuplicateKey(signature);
  signature.fullLineFingerprint = createFullLineFingerprint(signature);
  return signature;
}

function classifyCommittedDailyPaymentDuplicate(
  signature: LegacyDailyReceivedPaymentsImportSignature,
  lookup: {
    compositeKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
    fullLineFingerprintKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
    merchantReferenceKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
    transactionReferenceKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
  },
) {
  const exactMatch = signature.reference
    ? lookup.transactionReferenceKeys.get(signature.reference) ?? lookup.merchantReferenceKeys.get(signature.merchantReference)
    : lookup.merchantReferenceKeys.get(signature.merchantReference) ?? null;
  const compositeMatch = lookup.compositeKeys.get(signature.compositeDuplicateKey) ?? null;
  const fullLineMatch = lookup.fullLineFingerprintKeys.get(signature.fullLineFingerprint) ?? null;
  const hasReference = Boolean(signature.reference || signature.merchantReference);

  if (exactMatch) {
    return sameSignature(exactMatch, signature)
      ? {
          classification: "Already Imported - Exact Reference Match" as const,
          matchedSignature: exactMatch,
        }
      : {
          classification: "Reference Conflict" as const,
          matchedSignature: exactMatch,
        };
  }

  if (!hasReference && compositeMatch) {
    return sameSignature(compositeMatch, signature)
      ? {
          classification: "Already Imported - Composite Match" as const,
          matchedSignature: compositeMatch,
        }
      : {
          classification: "Potential Duplicate" as const,
          matchedSignature: compositeMatch,
        };
  }

  if (fullLineMatch) {
    return sameSignature(fullLineMatch, signature)
      ? {
          classification: hasReference ? ("Potential Duplicate" as const) : ("Already Imported - Composite Match" as const),
          matchedSignature: fullLineMatch,
        }
      : {
          classification: "Potential Duplicate" as const,
          matchedSignature: fullLineMatch,
        };
  }

  if (compositeMatch) {
    return {
      classification: "Potential Duplicate" as const,
      matchedSignature: compositeMatch,
    };
  }

  return {
    classification: null,
    matchedSignature: null,
  };
}

async function loadPaymentStoreValues(db: IDBDatabase) {
  const transaction = db.transaction(
    [prototypeIndexedDbStoreNames.payments, prototypeIndexedDbStoreNames.paymentImportBatches],
    "readonly",
  );
  const paymentStore = transaction.objectStore(prototypeIndexedDbStoreNames.payments);
  const batchStore = transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportBatches);
  const payments = (await requestToPromise(paymentStore.getAll())) as PaymentHistoryRow[];
  const batches = (await requestToPromise(batchStore.getAll())) as LegacyDailyReceivedPaymentBatchRecord[];
  await transactionDone(transaction);

  return {
    batches: batches.sort((left, right) => right.importedAt.localeCompare(left.importedAt)),
    payments,
  };
}

export async function loadLegacyDailyReceivedPaymentsHistorySnapshotFromIndexedDb() {
  const db = await openDailyReceivedPaymentsDatabase();
  const { payments } = await loadPaymentStoreValues(db);
  return buildHistorySnapshotFromPayments(payments);
}

export async function loadLegacyDailyReceivedPaymentsBatchesFromIndexedDb() {
  const db = await openDailyReceivedPaymentsDatabase();
  const { batches } = await loadPaymentStoreValues(db);
  return batches;
}

export async function loadLegacyDailyReceivedPaymentRecordsFromIndexedDb() {
  const db = await openDailyReceivedPaymentsDatabase();
  const transaction = db.transaction(prototypeIndexedDbStoreNames.payments, "readonly");
  const store = transaction.objectStore(prototypeIndexedDbStoreNames.payments);
  const records = (await requestToPromise(store.getAll())) as PaymentHistoryRow[];
  await transactionDone(transaction);

  return records.sort((left, right) => right.paidOn.localeCompare(left.paidOn) || left.sourceRow - right.sourceRow);
}

export async function loadLegacyDailyReceivedPaymentRecentHistoryFromIndexedDb(studentId: string) {
  const normalizedStudentId = normalizeText(studentId).replace(/\s*\/\s*/g, "/").replace(/\s+/g, "").toUpperCase();
  const records = await loadLegacyDailyReceivedPaymentRecordsFromIndexedDb();
  return records.filter((record) => record.normalizedStudentId === normalizedStudentId);
}

function buildBatchRecordFromParseResult(
  input: {
    batchId: string;
    fileChecksum: string;
    fileName: string;
    importMode: LegacyDailyReceivedPaymentsImportMode;
    approvalAuthority: "President" | "Vice President" | "CEO";
    generatedBy: string;
    importedAt: string;
  },
  parseResult: LegacyDailyReceivedPaymentsImportParseResult,
  postingStatus: LegacyDailyReceivedPaymentPostingStatus,
  paymentCount: number,
): LegacyDailyReceivedPaymentBatchRecord {
  const { summary } = parseResult;

  return {
    academicYear: summary.paymentPeriodCounts[0]?.academicYear ?? "",
    alreadyImportedRows: summary.alreadyImportedRows,
    alreadyImportedTotal: summary.alreadyImportedTotal,
    batchId: input.batchId,
    approvalAuthority: input.approvalAuthority,
    difference: summary.difference,
    errorRows: summary.errorRows,
    fileChecksum: input.fileChecksum,
    fileName: input.fileName,
    generatedBy: input.generatedBy,
    importMode: input.importMode,
    importableRows: summary.importableRows,
    importableTotal: summary.importableTotal,
    importedAt: input.importedAt,
    matchedStudentRows: summary.matchedStudentRows,
    newRows: summary.newRows,
    newTotal: summary.newTotal,
    paymentCount,
    paymentDateRangeEnd: summary.paymentDateRangeEnd,
    paymentDateRangeStart: summary.paymentDateRangeStart,
    postingStatus,
    processedRows: summary.processedRows,
    referenceConflictRows: summary.referenceConflictRows,
    reviewRequiredRows: summary.reviewRequiredRows,
    reviewRequiredTotal: summary.reviewRequiredTotal,
    sourceRows: summary.sourceRows,
    sourceTotal: summary.sourceTotal,
    totalAmount: summary.totalAmount,
    uniqueMerchantReferences: summary.uniqueMerchantReferences,
    uniqueStudentIds: summary.uniqueStudentIds,
    uniqueTransactionReferences: summary.uniqueTransactionReferences,
    unmatchedStudentRows: summary.unmatchedStudentRows,
    warningRows: summary.warningRows,
    zeroAmountRows: summary.zeroAmountRows,
  };
}

export async function postLegacyDailyReceivedPaymentsBatchToIndexedDb(
  input: {
    batchId: string;
    fileChecksum: string;
    fileName: string;
    importMode: LegacyDailyReceivedPaymentsImportMode;
    importedAt: string;
    parseResult: LegacyDailyReceivedPaymentsImportParseResult;
    approvalAuthority: "President" | "Vice President" | "CEO";
    generatedBy: string;
    sourceFileName: string;
    issueResolutions?: DailyReceivedPaymentsIssueResolutionRecord[];
  },
  options?: {
    onProgress?: (state: {
      processed: number;
      step: string;
      total: number;
    }) => void;
  },
) {
  const db = await openDailyReceivedPaymentsDatabase();
  const issueResolutionRows = new Map(
    (input.issueResolutions ?? []).map((resolution) => [resolution.rowKey, resolution] as const),
  );
  const unresolvedBlockingRows = input.parseResult.rows.filter((row) => {
    if (!(
      row.validationResult === "Error" ||
      row.classification === "Reference Conflict" ||
      row.classification === "Unmatched Student" ||
      row.classification === "Zero Amount – Review Required" ||
      row.classification === "Review Required"
    )) {
      return false;
    }

    return !issueResolutionRows.has(`${row.sourceRowNumber}-${row.duplicateKey}`);
  });

  if (unresolvedBlockingRows.length > 0) {
    throw new Error("The batch contains rows that require Finance review before posting.");
  }

  const { batches: existingBatches, payments: committedPayments } = await loadPaymentStoreValues(db);
  if (existingBatches.some((batch) => batch.fileChecksum === input.fileChecksum && batch.postingStatus === "Posted")) {
    throw new Error("This payment report has already been posted.");
  }

  const total = input.parseResult.rows.length;
  const committedPaymentLookups = {
    compositeKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
    fullLineFingerprintKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
    merchantReferenceKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
    transactionReferenceKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
  };

  for (const payment of committedPayments) {
    const signature = signatureFromPaymentRecord(payment);
    committedPaymentLookups.compositeKeys.set(signature.compositeDuplicateKey, signature);
    committedPaymentLookups.fullLineFingerprintKeys.set(signature.fullLineFingerprint, signature);

    if (signature.reference) {
      committedPaymentLookups.transactionReferenceKeys.set(signature.reference, signature);
    }

    if (signature.merchantReference) {
      committedPaymentLookups.merchantReferenceKeys.set(signature.merchantReference, signature);
    }
  }

  let postedAmount = 0;
  let skippedCommittedDuplicateCount = 0;
  let skippedCommittedDuplicateAmount = 0;

  patchDailyReceivedPaymentsRuntimeState({
    error: null,
    posting: true,
    postingProcessed: 0,
    postingStep: "Preparing payment records",
    postingTotal: total,
    warning: null,
  });

  try {
    options?.onProgress?.({ processed: 0, step: "Preparing payment records", total });

    const transaction = db.transaction(
      [
        prototypeIndexedDbStoreNames.payments,
        prototypeIndexedDbStoreNames.paymentImportBatches,
        prototypeIndexedDbStoreNames.paymentImportSourceRows,
        prototypeIndexedDbStoreNames.paymentAllocations,
        prototypeIndexedDbStoreNames.paymentImportIssues,
      ],
      "readwrite",
    );
    const paymentStore = transaction.objectStore(prototypeIndexedDbStoreNames.payments);
    const batchStore = transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportBatches);
    const sourceRowStore = transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportSourceRows);
    const allocationStore = transaction.objectStore(prototypeIndexedDbStoreNames.paymentAllocations);
    const issueStore = transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportIssues);

    const batchRecord = buildBatchRecordFromParseResult(
      {
        batchId: input.batchId,
        fileChecksum: input.fileChecksum,
        fileName: input.fileName,
        approvalAuthority: input.approvalAuthority,
        generatedBy: input.generatedBy,
        importMode: input.importMode,
        importedAt: input.importedAt,
      },
      input.parseResult,
      "Posting",
      input.parseResult.summary.newRows,
    );

    const paymentRecords: LegacyDailyReceivedPaymentRecord[] = [];

    for (const resolution of input.issueResolutions ?? []) {
      await requestToPromise(issueStore.add({
        batchId: input.batchId,
        issueId: `${input.batchId}:${resolution.sourceRowNumber}:resolution`,
        issueType: resolution.action,
        message: `${resolution.action}. ${resolution.reason}`,
        normalizedStudentId: resolution.studentId,
        resolutionStatus: "Resolved",
        sourceRow: resolution.sourceRowNumber,
        severity: "warning",
      }));
    }

    for (const row of input.parseResult.rows) {
      const issueBase = {
        batchId: input.batchId,
        normalizedStudentId: row.normalized.studentId,
        sourceRow: row.sourceRowNumber,
      } satisfies Omit<LegacyDailyReceivedPaymentIssueRecord, "issueId" | "issueType" | "message" | "resolutionStatus" | "severity">;

      for (const warningCode of row.warningCodes) {
        await requestToPromise(issueStore.add({
          ...issueBase,
          issueId: `${input.batchId}:${row.sourceRowNumber}:${warningCode}`,
          issueType: warningCode,
          message: row.notes.find((note) => note.toLowerCase().includes(warningCode.replace(/-/g, " "))) ?? warningCode,
          resolutionStatus: "Open",
          severity: "warning",
        }));
      }

      if (row.validationResult === "Error" && !issueResolutionRows.has(`${row.sourceRowNumber}-${row.duplicateKey}`)) {
        await requestToPromise(issueStore.add({
          ...issueBase,
          issueId: `${input.batchId}:${row.sourceRowNumber}:validation`,
          issueType: "Validation",
          message: row.notes[0] ?? "Validation error.",
          resolutionStatus: "Open",
          severity: "error",
        }));
      }

      const postingSignature = signatureFromParsedDailyPaymentRow(row);
      const committedDuplicate = classifyCommittedDailyPaymentDuplicate(postingSignature, committedPaymentLookups);
      const postingClassification = committedDuplicate.classification ?? row.classification;
      const postingNotes = committedDuplicate.classification
        ? [...row.notes, "Duplicate rechecked against committed payment history during posting."]
        : row.notes;

      await requestToPromise(sourceRowStore.put({
        academicYear: row.normalized.academicYear,
        amount: row.normalized.amount ?? 0,
        amountText: formatAmountText(row.normalized.amount),
        batchId: input.batchId,
        classification: postingClassification,
        compositeDuplicateKey: postingSignature.compositeDuplicateKey,
        fileChecksum: input.fileChecksum,
        fullLineFingerprint: postingSignature.fullLineFingerprint,
        historicalGrade: row.normalized.historicalGrade,
        importBatchId: input.batchId,
        importMode: input.importMode,
        merchantReference: postingSignature.merchantReference,
        normalized: row.normalized,
        normalizedBills: postingSignature.normalizedBills,
        normalizedPaymentStatus: row.normalized.paymentStatus,
        normalizedStudentId: row.normalized.studentId,
        normalizedStudentName: postingSignature.studentName,
        notes: postingNotes,
        paidOn: row.normalized.paidOn,
        paymentPeriod: row.normalized.paymentPeriod,
        postingStatus: "Posted",
        raw: row.raw,
        rawBills: row.raw.Bills,
        rawPaymentStatus: row.raw.paymentStatus,
        rawStudentId: row.raw.studentId,
        sourceFilename: input.sourceFileName,
        sourceRow: row.sourceRowNumber,
        sourceRowKey: createPaymentImportSourceRowKey(input.batchId, row.sourceRowNumber),
        studentMatchResult: row.studentMatchResult,
        transactionReference: postingSignature.reference,
        validationResult: row.validationResult,
        warningCodes: row.warningCodes,
      } satisfies LegacyDailyReceivedPaymentRecord));

      if (postingClassification !== "New Transaction") {
        if (row.classification === "New Transaction") {
          skippedCommittedDuplicateCount += 1;
          skippedCommittedDuplicateAmount += row.normalized.amount ?? 0;
        }

        continue;
      }

      const paymentRecord: LegacyDailyReceivedPaymentRecord = {
        academicYear: row.normalized.academicYear,
        amount: row.normalized.amount ?? 0,
        amountText: formatAmountText(row.normalized.amount),
        batchId: input.batchId,
        classification: postingClassification,
        compositeDuplicateKey: postingSignature.compositeDuplicateKey,
        fileChecksum: input.fileChecksum,
        fullLineFingerprint: postingSignature.fullLineFingerprint,
        historicalGrade: row.normalized.historicalGrade,
        importBatchId: input.batchId,
        importMode: input.importMode,
        merchantReference: postingSignature.merchantReference,
        normalized: row.normalized,
        normalizedBills: postingSignature.normalizedBills,
        normalizedPaymentStatus: row.normalized.paymentStatus,
        normalizedStudentId: row.normalized.studentId,
        normalizedStudentName: postingSignature.studentName,
        notes: postingNotes,
        paidOn: row.normalized.paidOn,
        paymentPeriod: row.normalized.paymentPeriod,
        postingStatus: "Posted",
        raw: row.raw,
        rawBills: row.raw.Bills,
        rawPaymentStatus: row.raw.paymentStatus,
        rawStudentId: row.raw.studentId,
        sourceFilename: input.sourceFileName,
        sourceRow: row.sourceRowNumber,
        studentMatchResult: row.studentMatchResult,
        transactionReference: postingSignature.reference,
        validationResult: row.validationResult,
        warningCodes: row.warningCodes,
      };

      const paymentId = (await requestToPromise(paymentStore.add(paymentRecord))) as number;

      paymentRecords.push({
        ...paymentRecord,
        paymentId,
      });

      committedPaymentLookups.transactionReferenceKeys.set(postingSignature.reference, postingSignature);
      committedPaymentLookups.merchantReferenceKeys.set(postingSignature.merchantReference, postingSignature);
      committedPaymentLookups.compositeKeys.set(postingSignature.compositeDuplicateKey, postingSignature);
      committedPaymentLookups.fullLineFingerprintKeys.set(postingSignature.fullLineFingerprint, postingSignature);

      await requestToPromise(allocationStore.add({
        academicYear: row.normalized.academicYear,
        allocationId: createAllocationId(input.batchId, row.sourceRowNumber),
        amount: row.normalized.amount ?? 0,
        batchId: input.batchId,
        fileChecksum: input.fileChecksum,
        importBatchId: input.batchId,
        normalizedStudentId: row.normalized.studentId,
        paidOn: row.normalized.paidOn,
        paymentId,
        paymentPeriod: row.normalized.paymentPeriod,
        postingStatus: "Posted",
        sourceRow: row.sourceRowNumber,
      } satisfies LegacyDailyReceivedPaymentAllocationRecord));

      postedAmount += row.normalized.amount ?? 0;
    }

    let processed = 0;
    for (let index = 0; index < input.parseResult.rows.length; index += 1) {
      processed += 1;
      patchDailyReceivedPaymentsRuntimeState({
        postingProcessed: processed,
        postingStep: "Writing audit records",
        postingTotal: total,
      });
      options?.onProgress?.({ processed, step: "Writing audit records", total });
    }

    batchRecord.alreadyImportedRows += skippedCommittedDuplicateCount;
    batchRecord.alreadyImportedTotal += skippedCommittedDuplicateAmount;
    batchRecord.newRows = paymentRecords.length;
    batchRecord.newTotal = postedAmount;
    batchRecord.paymentCount = paymentRecords.length;
    batchRecord.postingStatus = "Posted";

    await requestToPromise(batchStore.put({
      ...batchRecord,
    }));

    await transactionDone(transaction);

    const { batches, payments } = await loadPaymentStoreValues(db);
    const verificationSnapshot = buildHistorySnapshotFromPayments(payments);
    seedLegacyDailyReceivedPaymentsImportHistory(verificationSnapshot);

    const verificationPayments = await loadLegacyDailyReceivedPaymentRecordsFromIndexedDb();
    const verificationBatch = batches.find((item) => item.batchId === input.batchId) ?? null;
    if (!verificationBatch || verificationPayments.length < paymentRecords.length) {
      throw new Error("The posted daily payment batch could not be verified after the IndexedDB write completed.");
    }

    patchDailyReceivedPaymentsRuntimeState({
      currentBatchSummary: verificationBatch,
      error: null,
      initialized: true,
      lastUpdatedVersion: Date.now(),
      loading: false,
      posting: false,
      postingProcessed: total,
      postingStep: "Posting complete",
      postingTotal: total,
      postedBatchCount: batches.length,
      postedPaymentCount: verificationPayments.length,
      warning: null,
    });

    options?.onProgress?.({ processed: total, step: "Posting complete", total });

    return {
      batchId: input.batchId,
      createdCount: paymentRecords.length,
      existingCount: input.parseResult.summary.alreadyImportedRows + skippedCommittedDuplicateCount,
      fileName: input.fileName,
      importedAt: input.importedAt,
      postedAmount,
      paymentCount: paymentRecords.length,
      recordCount: input.parseResult.rows.length,
      sourceRowCount: input.parseResult.summary.sourceRows,
    } satisfies LegacyDailyReceivedPaymentBatchOutcome;
  } catch (error) {
    const message = error instanceof DOMException && error.name === "QuotaExceededError"
      ? "The browser could not store the complete daily payment batch. No records were posted."
      : error instanceof Error
        ? error.message
        : "The daily received-payment batch could not be posted.";

    patchDailyReceivedPaymentsRuntimeState({
      error: message,
      posting: false,
      postingStep: null,
      postingTotal: 0,
    });
    throw new Error(message);
  }
}

async function initializeDailyReceivedPaymentsRuntime() {
  if (typeof window === "undefined") {
    return;
  }

  if (dailyReceivedPaymentsInitializationPromise) {
    return dailyReceivedPaymentsInitializationPromise;
  }

  dailyReceivedPaymentsInitializationPromise = (async () => {
    patchDailyReceivedPaymentsRuntimeState({ loading: true, error: null, warning: null });

    try {
      const db = await openDailyReceivedPaymentsDatabase();
      const { batches, payments } = await loadPaymentStoreValues(db);
      const verificationSnapshot = buildHistorySnapshotFromPayments(payments);
      seedLegacyDailyReceivedPaymentsImportHistory(verificationSnapshot);

      patchDailyReceivedPaymentsRuntimeState({
        currentBatchSummary: batches[0] ?? null,
        initialized: true,
        loading: false,
        postedBatchCount: batches.length,
        postedPaymentCount: payments.length,
        warning: null,
      });

      if (!dailyReceivedPaymentsStorageListenerAttached) {
        window.addEventListener("storage", handleDailyReceivedPaymentsStorageEvent);
        dailyReceivedPaymentsStorageListenerAttached = true;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The daily received-payment store could not be initialized.";
      patchDailyReceivedPaymentsRuntimeState({
        error: message,
        initialized: true,
        loading: false,
      });
    } finally {
      dailyReceivedPaymentsInitializationPromise = null;
    }
  })();

  return dailyReceivedPaymentsInitializationPromise;
}

function handleDailyReceivedPaymentsStorageEvent(event: StorageEvent) {
  if (event.storageArea !== window.localStorage) {
    return;
  }

  void initializeDailyReceivedPaymentsRuntime();
}

export function usePrototypeDailyReceivedPaymentsStore() {
  useEffect(() => {
    void initializeDailyReceivedPaymentsRuntime();
  }, []);

  const store = useSyncExternalStore(
    subscribeDailyReceivedPaymentsRuntime,
    getDailyReceivedPaymentsRuntimeSnapshot,
    getDailyReceivedPaymentsRuntimeServerSnapshot,
  );

  const refresh = useMemo(() => {
    return () => {
      void initializeDailyReceivedPaymentsRuntime();
    };
  }, []);

  return {
    refresh,
    store,
  };
}

export async function loadPrototypeDailyReceivedPaymentsHistorySnapshot() {
  return loadLegacyDailyReceivedPaymentsHistorySnapshotFromIndexedDb();
}

export async function loadPrototypeDailyReceivedPaymentsRecords() {
  return loadLegacyDailyReceivedPaymentRecordsFromIndexedDb();
}

export async function loadPrototypeDailyReceivedPaymentsExecutiveReport() {
  const db = await openDailyReceivedPaymentsDatabase();
  const { batches, payments } = await loadPaymentStoreValues(db);
  const sourceRowsTransaction = db.transaction(prototypeIndexedDbStoreNames.paymentImportSourceRows, "readonly");
  const sourceRowsStore = sourceRowsTransaction.objectStore(prototypeIndexedDbStoreNames.paymentImportSourceRows);
  const sourceRows = (await requestToPromise(sourceRowsStore.getAll())) as PaymentHistoryRow[];
  await transactionDone(sourceRowsTransaction);
  const students = await loadPrototypeFinanceStudentDetailsFromIndexedDb();

  return buildPrototypeDailyReceivedPaymentsExecutiveReport({
    batches,
    generatedAt: new Date().toISOString(),
    payments,
    sourceRows,
    students,
  });
}

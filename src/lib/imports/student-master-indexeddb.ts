"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import { financeStudentDetails, financeStudentRecords } from "@/lib/demo-data";
import {
  buildPrototypeFinanceStudentDetails,
  buildPrototypeStudentMasterPosting,
} from "@/lib/imports/student-master-prototype-store";
import type {
  PrototypeFinanceStudentDetail,
  PrototypeStudentMasterRecordStatus,
  PrototypeStudentMasterPostedRecord,
  PrototypeStudentMasterStore,
} from "@/types/student-master-posting";
import type { StudentMasterImportRow, StudentMasterSavedResolution, StudentMasterStoredResolution } from "@/types/student-master";

export const prototypeStudentMasterDbName = "AMCERPPrototypeDB";
export const prototypeStudentMasterDbVersion = 1;
export const prototypeStudentMasterStoreNames = {
  conflictResolutions: "conflictResolutions",
  enrollments: "enrollments",
  studentImportBatches: "studentImportBatches",
  studentImportSourceRows: "studentImportSourceRows",
  students: "students",
} as const;

const prototypeStudentMasterLegacyStoreKey = "amc-erp:prototype-student-master-store";
const prototypeStudentMasterMigrationFlagKey = "amc-erp:prototype-student-master-migration-complete";
export const prototypeStudentMasterStudentKeyPath = "normalizedStudentId" as const;

export type PrototypeStudentMasterPostingProgressStep =
  | "Preparing records"
  | "Writing students"
  | "Writing enrollments"
  | "Writing audit records"
  | "Finalizing batch"
  | "Posting complete";

export type PrototypeStudentMasterBatchSummary = {
  batchId: string;
  conflictCount: number;
  createdCount: number;
  duplicateCount: number;
  enrollmentCount: number;
  fileName: string;
  postedAt: string;
  recordCount: number;
  sourceRowCount: number;
  status: "Idle" | "Posting" | "Posted" | "Failed" | "Inconsistent";
};

export type PrototypeStudentMasterRuntimeState = {
  currentBatchSummary: PrototypeStudentMasterBatchSummary | null;
  error: string | null;
  initialized: boolean;
  lastUpdatedVersion: number;
  loading: boolean;
  migrationComplete: boolean;
  postedStudentCount: number;
  posting: boolean;
  postingProcessed: number;
  postingStep: PrototypeStudentMasterPostingProgressStep | null;
  postingTotal: number;
  warning: string | null;
};

type PrototypeStudentMasterStoredConflictResolution = {
  batchId: string;
  decision: StudentMasterStoredResolution["decision"];
  duplicateGroupId: string;
  normalizedStudentId: string;
  reason: string;
  reviewer: string;
  resolutionId: string;
  reviewedAt: string;
  reviewedFieldSelections: StudentMasterStoredResolution["reviewedFieldSelections"];
  sourceRowNumbers: number[];
  status: StudentMasterStoredResolution["status"];
};

type PrototypeStudentMasterEnrollmentRecord = {
  academicYear: string;
  batchId: string;
  branch: string;
  createdAt: string;
  enrollmentRecordId: string;
  feeCategory: string;
  intakeSection: string;
  legacyStudentId: string;
  normalizedStudentId: string;
  postingStatus: PrototypeStudentMasterRecordStatus;
  program: string;
};

type PrototypeStudentMasterSourceRowRecord = {
  batchId: string;
  duplicateInPrototypeDataset: boolean;
  duplicateInSourceFile: boolean;
  hasBranchColumn: boolean;
  matchResult: StudentMasterImportRow["matchResult"];
  normalizedStudentId: string;
  notes: string[];
  proposedDestinationFields: StudentMasterImportRow["proposedDestinationFields"];
  raw: StudentMasterImportRow["raw"];
  rawBranchClassification: StudentMasterImportRow["rawBranchClassification"];
  rawStudentId: string;
  resolutionId: string | null;
  sheetName: string;
  sourceFilename: string;
  sourceRow: number;
  sourceRowKey: string;
  validationMessages: string[];
  validationResult: StudentMasterImportRow["validationResult"];
};

type PrototypeStudentMasterBatchRecord = {
  batchId: string;
  createdCount: number;
  conflictCount: number;
  duplicateCount: number;
  enrollmentCount: number;
  fileName: string;
  importProfile: string;
  postedAt: string;
  recordCount: number;
  sourceRowCount: number;
  status: PrototypeStudentMasterBatchSummary["status"];
};

type PrototypeStudentMasterDatabase = IDBDatabase;

const prototypeStudentMasterServerSnapshot: PrototypeStudentMasterRuntimeState = {
  currentBatchSummary: null,
  error: null,
  initialized: false,
  lastUpdatedVersion: 0,
  loading: false,
  migrationComplete: false,
  postedStudentCount: 0,
  posting: false,
  postingProcessed: 0,
  postingStep: null,
  postingTotal: 0,
  warning: null,
};

const prototypeStudentMasterRuntimeListeners = new Set<() => void>();
let prototypeStudentMasterRuntimeState = prototypeStudentMasterServerSnapshot;
let prototypeStudentMasterDatabasePromise: Promise<PrototypeStudentMasterDatabase> | null = null;
let prototypeStudentMasterInitializationPromise: Promise<void> | null = null;
let prototypeStudentMasterStorageListenerAttached = false;

function emitPrototypeStudentMasterRuntimeState(nextState: PrototypeStudentMasterRuntimeState) {
  if (JSON.stringify(nextState) === JSON.stringify(prototypeStudentMasterRuntimeState)) {
    return;
  }

  prototypeStudentMasterRuntimeState = nextState;
  prototypeStudentMasterRuntimeListeners.forEach((listener) => listener());
}

function patchPrototypeStudentMasterRuntimeState(patch: Partial<PrototypeStudentMasterRuntimeState>) {
  emitPrototypeStudentMasterRuntimeState({
    ...prototypeStudentMasterRuntimeState,
    ...patch,
  });
}

function getPrototypeStudentMasterRuntimeSnapshot() {
  return prototypeStudentMasterRuntimeState;
}

function getPrototypeStudentMasterRuntimeServerSnapshot() {
  return prototypeStudentMasterServerSnapshot;
}

function subscribePrototypeStudentMasterRuntime(listener: () => void) {
  prototypeStudentMasterRuntimeListeners.add(listener);

  return () => {
    prototypeStudentMasterRuntimeListeners.delete(listener);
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

function openPrototypeStudentMasterDatabase() {
  if (prototypeStudentMasterDatabasePromise) {
    return prototypeStudentMasterDatabasePromise;
  }

  prototypeStudentMasterDatabasePromise = new Promise<PrototypeStudentMasterDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(prototypeStudentMasterDbName, prototypeStudentMasterDbVersion);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(prototypeStudentMasterStoreNames.students)) {
        const studentsStore = db.createObjectStore(prototypeStudentMasterStoreNames.students, {
          keyPath: prototypeStudentMasterStudentKeyPath,
        });
        studentsStore.createIndex("academicYear", "academicYear", { unique: false });
        studentsStore.createIndex("program", "program", { unique: false });
        studentsStore.createIndex("branch", "branch", { unique: false });
        studentsStore.createIndex("paymentStatus", "paymentStatus", { unique: false });
        studentsStore.createIndex("financialClearance", "financialClearance", { unique: false });
        studentsStore.createIndex("recordStatus", "recordStatus", { unique: false });
      }

      if (!db.objectStoreNames.contains(prototypeStudentMasterStoreNames.enrollments)) {
        const enrollmentsStore = db.createObjectStore(prototypeStudentMasterStoreNames.enrollments, {
          keyPath: "enrollmentRecordId",
        });
        enrollmentsStore.createIndex("normalizedStudentId", "normalizedStudentId", { unique: false });
        enrollmentsStore.createIndex("batchId", "batchId", { unique: false });
        enrollmentsStore.createIndex("academicYear", "academicYear", { unique: false });
        enrollmentsStore.createIndex("program", "program", { unique: false });
        enrollmentsStore.createIndex("branch", "branch", { unique: false });
        enrollmentsStore.createIndex("postingStatus", "postingStatus", { unique: false });
      }

      if (!db.objectStoreNames.contains(prototypeStudentMasterStoreNames.studentImportBatches)) {
        const batchesStore = db.createObjectStore(prototypeStudentMasterStoreNames.studentImportBatches, {
          keyPath: "batchId",
        });
        batchesStore.createIndex("postedAt", "postedAt", { unique: false });
        batchesStore.createIndex("status", "status", { unique: false });
      }

      if (!db.objectStoreNames.contains(prototypeStudentMasterStoreNames.studentImportSourceRows)) {
        const sourceRowsStore = db.createObjectStore(prototypeStudentMasterStoreNames.studentImportSourceRows, {
          keyPath: "sourceRowKey",
        });
        sourceRowsStore.createIndex("batchId", "batchId", { unique: false });
        sourceRowsStore.createIndex("sourceRow", "sourceRow", { unique: false });
        sourceRowsStore.createIndex("normalizedStudentId", "normalizedStudentId", { unique: false });
        sourceRowsStore.createIndex("validationResult", "validationResult", { unique: false });
      }

      if (!db.objectStoreNames.contains(prototypeStudentMasterStoreNames.conflictResolutions)) {
        const conflictResolutionsStore = db.createObjectStore(prototypeStudentMasterStoreNames.conflictResolutions, {
          keyPath: "resolutionId",
        });
        conflictResolutionsStore.createIndex("batchId", "batchId", { unique: false });
        conflictResolutionsStore.createIndex("normalizedStudentId", "normalizedStudentId", { unique: false });
        conflictResolutionsStore.createIndex("status", "status", { unique: false });
        conflictResolutionsStore.createIndex("decision", "decision", { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Unable to open the prototype Student Master database."));
    };
  });

  return prototypeStudentMasterDatabasePromise;
}

function loadPrototypeStudentMasterLegacyStoreValue() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(prototypeStudentMasterLegacyStoreKey);
}

function markPrototypeStudentMasterMigrationComplete() {
  try {
    window.localStorage.setItem(prototypeStudentMasterMigrationFlagKey, "true");
  } catch (error) {
    console.warn("Unable to store the prototype Student Master migration flag.", error);
  }
}

function isPrototypeStudentMasterMigrationComplete() {
  if (typeof window === "undefined") {
    return true;
  }

  return window.localStorage.getItem(prototypeStudentMasterMigrationFlagKey) === "true";
}

function createSeedEnrollmentRecord(detail: PrototypeFinanceStudentDetail): PrototypeStudentMasterEnrollmentRecord {
  const normalizedStudentId = detail.normalizedStudentId ?? detail.canonicalStudentId ?? detail.id;
  return {
    academicYear: detail.academicYear,
    batchId: "Seed Student Data",
    branch: detail.branch,
    createdAt: "Seed Student Data",
    enrollmentRecordId: `seed:${normalizedStudentId}`,
    feeCategory: detail.legacyFeeCategory,
    intakeSection: detail.intakeSection,
    legacyStudentId: normalizedStudentId,
    normalizedStudentId,
    postingStatus: detail.recordStatus,
    program: detail.program,
  };
}

function createPostedEnrollmentRecord(record: PrototypeStudentMasterPostedRecord): PrototypeStudentMasterEnrollmentRecord {
  return {
    academicYear: record.academicYear,
    batchId: record.studentMasterImportBatch,
    branch: record.branch,
    createdAt: record.importBatchId,
    enrollmentRecordId: `${record.importBatchId}:${record.normalizedStudentId}`,
    feeCategory: record.legacyFeeCategory,
    intakeSection: record.intakeSection,
    legacyStudentId: record.rawStudentId ?? record.normalizedStudentId,
    normalizedStudentId: record.normalizedStudentId,
    postingStatus: record.recordStatus,
    program: record.program,
  };
}

async function countPrototypeStudentMasterStoreEntries(
  db: PrototypeStudentMasterDatabase,
  storeName: keyof typeof prototypeStudentMasterStoreNames,
) {
  const transaction = db.transaction(prototypeStudentMasterStoreNames[storeName], "readonly");
  const store = transaction.objectStore(prototypeStudentMasterStoreNames[storeName]);
  const count = await requestToPromise(store.count());
  await transactionDone(transaction);
  return count;
}

export async function countPrototypeStudentMasterStudents(db?: PrototypeStudentMasterDatabase) {
  const database = db ?? await openPrototypeStudentMasterDatabase();
  return countPrototypeStudentMasterStoreEntries(database, "students");
}

export const countStudents = countPrototypeStudentMasterStudents;

export async function countPrototypeStudentMasterEnrollments(db?: PrototypeStudentMasterDatabase) {
  const database = db ?? await openPrototypeStudentMasterDatabase();
  return countPrototypeStudentMasterStoreEntries(database, "enrollments");
}

export const countEnrollments = countPrototypeStudentMasterEnrollments;

export async function countPrototypeStudentMasterBatches(db?: PrototypeStudentMasterDatabase) {
  const database = db ?? await openPrototypeStudentMasterDatabase();
  return countPrototypeStudentMasterStoreEntries(database, "studentImportBatches");
}

export const countStudentImportBatches = countPrototypeStudentMasterBatches;

export async function countPrototypeStudentMasterSourceRows(db?: PrototypeStudentMasterDatabase) {
  const database = db ?? await openPrototypeStudentMasterDatabase();
  return countPrototypeStudentMasterStoreEntries(database, "studentImportSourceRows");
}

export const countStudentImportSourceRows = countPrototypeStudentMasterSourceRows;

export async function countPrototypeStudentMasterConflictResolutions(db?: PrototypeStudentMasterDatabase) {
  const database = db ?? await openPrototypeStudentMasterDatabase();
  return countPrototypeStudentMasterStoreEntries(database, "conflictResolutions");
}

export const countConflictResolutions = countPrototypeStudentMasterConflictResolutions;

async function getPrototypeStudentMasterStudentRecordById(db: PrototypeStudentMasterDatabase, normalizedStudentId: string) {
  const transaction = db.transaction(prototypeStudentMasterStoreNames.students, "readonly");
  const store = transaction.objectStore(prototypeStudentMasterStoreNames.students);
  const record = await requestToPromise(store.get(normalizedStudentId));
  await transactionDone(transaction);
  return record as PrototypeFinanceStudentDetail | undefined;
}

function createSourceRowRecord(
  batchId: string,
  fileName: string,
  row: StudentMasterImportRow,
  resolution: StudentMasterSavedResolution | null,
): PrototypeStudentMasterSourceRowRecord {
  const normalizedStudentId = row.normalized.studentId || row.raw.studentId;
  return {
    batchId,
    duplicateInPrototypeDataset: row.duplicateInPrototypeDataset,
    duplicateInSourceFile: row.duplicateInSourceFile,
    hasBranchColumn: row.hasBranchColumn,
    matchResult: row.matchResult,
    normalizedStudentId,
    notes: row.notes,
    proposedDestinationFields: row.proposedDestinationFields,
    raw: row.raw,
    rawBranchClassification: row.rawBranchClassification,
    rawStudentId: row.raw.studentId,
    resolutionId: resolution ? `${batchId}:${normalizedStudentId}` : null,
    sheetName: row.sheetName,
    sourceFilename: fileName,
    sourceRow: row.sourceRowNumber,
    sourceRowKey: `${batchId}:${row.sourceRowNumber}`,
    validationMessages: row.validationMessages,
    validationResult: row.validationResult,
  };
}

function createPostedFinanceStudentDetail(record: PrototypeStudentMasterPostedRecord): PrototypeFinanceStudentDetail {
  return {
    academicYear: record.academicYear,
    amountDue: record.amountDue,
    amountPaid: record.amountPaid,
    balance: record.balance,
    branch: record.branch,
    canonicalStudentId: record.canonicalStudentId,
    firstName: record.firstName,
    financialClearance: record.financialClearance,
    fullName: record.fullName,
    id: record.canonicalStudentId,
    intakeSection: record.intakeSection,
    lastName: record.lastName,
    legacyFeeCategory: record.legacyFeeCategory,
    ledger: [],
    middleName: record.middleName,
    normalizedStudentId: record.normalizedStudentId,
    penalties: 0,
    paymentStatus: record.paymentStatus,
    phone: record.phone,
    program: record.program,
    rawStudentId: record.rawStudentId,
    recordStatus: record.recordStatus,
    feeCategory: record.legacyFeeCategory,
    sourceFilename: record.sourceFilename,
    sourceRow: record.sourceRow,
    studentMasterImportBatch: record.studentMasterImportBatch,
    totalCharges: record.amountDue,
    totalPayments: record.amountPaid,
    waivers: 0,
  };
}

function createConflictResolutionRecord(
  batchId: string,
  normalizedStudentId: string,
  resolution: StudentMasterStoredResolution,
): PrototypeStudentMasterStoredConflictResolution {
  return {
    batchId,
    decision: resolution.decision,
    duplicateGroupId: resolution.duplicateGroupId,
    normalizedStudentId,
    reason: resolution.reason,
    reviewer: resolution.reviewer,
    resolutionId: `${batchId}:${normalizedStudentId}`,
    reviewedAt: resolution.reviewedAt,
    reviewedFieldSelections: resolution.reviewedFieldSelections ?? [],
    sourceRowNumbers: resolution.sourceRowNumbers,
    status: resolution.status,
  };
}

async function getPrototypeStudentMasterStoredStudents(db: PrototypeStudentMasterDatabase) {
  const transaction = db.transaction(prototypeStudentMasterStoreNames.students, "readonly");
  const store = transaction.objectStore(prototypeStudentMasterStoreNames.students);
  const values = (await requestToPromise(store.getAll())) as PrototypeFinanceStudentDetail[];
  await transactionDone(transaction);
  return values.sort((left, right) =>
    (left.normalizedStudentId ?? left.canonicalStudentId ?? left.id).localeCompare(
      right.normalizedStudentId ?? right.canonicalStudentId ?? right.id,
    ),
  );
}

async function getPrototypeStudentMasterStoredStudentIds(db: PrototypeStudentMasterDatabase) {
  const transaction = db.transaction(prototypeStudentMasterStoreNames.students, "readonly");
  const store = transaction.objectStore(prototypeStudentMasterStoreNames.students);
  const keys = (await requestToPromise(store.getAllKeys())) as string[];
  await transactionDone(transaction);
  return keys;
}

async function migratePrototypeStudentMasterLegacyStore(db: PrototypeStudentMasterDatabase) {
  if (isPrototypeStudentMasterMigrationComplete()) {
    return { migrated: false, warning: null };
  }

  const raw = loadPrototypeStudentMasterLegacyStoreValue();
  if (!raw) {
    markPrototypeStudentMasterMigrationComplete();
    return { migrated: false, warning: null };
  }

  let parsed: PrototypeStudentMasterStore | null = null;
  try {
    const candidate = JSON.parse(raw) as Partial<PrototypeStudentMasterStore>;
    parsed = {
      auditEntries: Array.isArray(candidate.auditEntries) ? candidate.auditEntries : [],
      postedBatches: Array.isArray(candidate.postedBatches) ? candidate.postedBatches : [],
      postedStudents: Array.isArray(candidate.postedStudents) ? candidate.postedStudents : [],
    };
  } catch (error) {
    const warning = "The saved prototype Student Master store could not be migrated from localStorage. The raw value was preserved.";
    console.warn(warning, error);
    return { migrated: false, warning };
  }

  if (!parsed) {
    return { migrated: false, warning: null };
  }

  const migrationPostedStore: PrototypeStudentMasterStore = {
    auditEntries: [],
    postedBatches: [],
    postedStudents: parsed.postedStudents,
  };
  const migrationStudents = buildPrototypeFinanceStudentDetails(financeStudentDetails, financeStudentRecords, migrationPostedStore);
  const transaction = db.transaction(
    [
      prototypeStudentMasterStoreNames.students,
      prototypeStudentMasterStoreNames.enrollments,
      prototypeStudentMasterStoreNames.studentImportBatches,
      prototypeStudentMasterStoreNames.studentImportSourceRows,
      prototypeStudentMasterStoreNames.conflictResolutions,
    ],
    "readwrite",
  );
  const studentStore = transaction.objectStore(prototypeStudentMasterStoreNames.students);
  const enrollmentStore = transaction.objectStore(prototypeStudentMasterStoreNames.enrollments);
  const batchStore = transaction.objectStore(prototypeStudentMasterStoreNames.studentImportBatches);
  const sourceRowStore = transaction.objectStore(prototypeStudentMasterStoreNames.studentImportSourceRows);
  const conflictStore = transaction.objectStore(prototypeStudentMasterStoreNames.conflictResolutions);

  for (const student of migrationStudents.details) {
    await requestToPromise(studentStore.put(student));
    await requestToPromise(enrollmentStore.put(createSeedEnrollmentRecord(student)));
  }

  for (const batch of parsed.postedBatches) {
    await requestToPromise(batchStore.put({
      batchId: batch.batchId,
      conflictCount: batch.auditEntries.length,
      createdCount: batch.recordCount,
      duplicateCount: 0,
      enrollmentCount: batch.recordCount,
      fileName: batch.fileName,
      importProfile: batch.importProfile,
      postedAt: batch.postedAt,
      recordCount: batch.recordCount,
      sourceRowCount: batch.auditEntries.length,
      status: "Posted",
    } as PrototypeStudentMasterBatchRecord));
  }

  for (const auditEntry of parsed.auditEntries) {
    await requestToPromise(sourceRowStore.put({
      batchId: auditEntry.batchId,
      duplicateInPrototypeDataset: false,
      duplicateInSourceFile: false,
      hasBranchColumn: true,
      matchResult: "Already Exists",
      normalizedStudentId: auditEntry.normalizedStudentId,
      notes: [auditEntry.reason],
      proposedDestinationFields: [],
      raw: auditEntry.originalSourceValues ? {
        branch: auditEntry.originalSourceValues.branch,
        fullName: auditEntry.originalSourceValues.fullName,
        grade: auditEntry.originalSourceValues.grade,
        phone: auditEntry.originalSourceValues.phone,
        studentCategory: auditEntry.originalSourceValues.studentCategory,
        studentId: auditEntry.rawStudentId,
      } : {
        branch: "",
        fullName: "",
        grade: "",
        phone: "",
        studentCategory: "",
        studentId: auditEntry.rawStudentId,
      },
      rawBranchClassification: "Mapped Branch",
      rawStudentId: auditEntry.rawStudentId,
      resolutionId: `${auditEntry.batchId}:${auditEntry.normalizedStudentId}`,
      sheetName: "Migration",
      sourceFilename: auditEntry.sourceFilename,
      sourceRow: auditEntry.sourceRow,
      sourceRowKey: `${auditEntry.batchId}:${auditEntry.sourceRow}`,
      validationMessages: [auditEntry.reason],
      validationResult: "Duplicate",
    }));
  }

  for (const postedStudent of parsed.postedStudents) {
    if (!postedStudent.resolutionApplied) {
      continue;
    }

    await requestToPromise(conflictStore.put(createConflictResolutionRecord(
      postedStudent.importBatchId,
      postedStudent.normalizedStudentId,
      postedStudent.resolutionApplied,
    )));
  }

  await transactionDone(transaction);

  try {
    window.localStorage.removeItem(prototypeStudentMasterLegacyStoreKey);
  } catch (error) {
    console.warn("Unable to remove the migrated prototype Student Master store from localStorage.", error);
  }

  markPrototypeStudentMasterMigrationComplete();

  return { migrated: true, warning: null };
}

async function initializePrototypeStudentMasterRuntime() {
  if (typeof window === "undefined") {
    return;
  }

  if (prototypeStudentMasterInitializationPromise) {
    return prototypeStudentMasterInitializationPromise;
  }

  prototypeStudentMasterInitializationPromise = (async () => {
    patchPrototypeStudentMasterRuntimeState({ loading: true, error: null, warning: null });

    try {
      const db = await openPrototypeStudentMasterDatabase();
      const migrationResult = await migratePrototypeStudentMasterLegacyStore(db);
      const postedStudentCount = await countPrototypeStudentMasterStudents(db);
      const currentBatchSummary = await loadLatestPrototypeStudentMasterBatchSummary(db);
      const verificationWarning =
        currentBatchSummary?.status === "Inconsistent"
          ? "The previous posting result could not be verified. No canonical student records were found."
          : null;

      patchPrototypeStudentMasterRuntimeState({
        currentBatchSummary,
        initialized: true,
        loading: false,
        migrationComplete: isPrototypeStudentMasterMigrationComplete(),
        postedStudentCount,
        warning: migrationResult.warning ?? verificationWarning,
      });

      if (!prototypeStudentMasterStorageListenerAttached) {
        window.addEventListener("storage", handlePrototypeStudentMasterStorageEvent);
        prototypeStudentMasterStorageListenerAttached = true;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The prototype Student Master store could not be initialized.";
      patchPrototypeStudentMasterRuntimeState({
        error: message,
        initialized: true,
        loading: false,
      });
    } finally {
      prototypeStudentMasterInitializationPromise = null;
    }
  })();

  return prototypeStudentMasterInitializationPromise;
}

function handlePrototypeStudentMasterStorageEvent(event: StorageEvent) {
  if (
    event.storageArea !== window.localStorage ||
    (event.key !== prototypeStudentMasterLegacyStoreKey &&
      event.key !== prototypeStudentMasterMigrationFlagKey)
  ) {
    return;
  }

  void initializePrototypeStudentMasterRuntime();
}

async function loadLatestPrototypeStudentMasterBatchSummary(db: PrototypeStudentMasterDatabase) {
  const transaction = db.transaction(prototypeStudentMasterStoreNames.studentImportBatches, "readonly");
  const store = transaction.objectStore(prototypeStudentMasterStoreNames.studentImportBatches);
  const batches = (await requestToPromise(store.getAll())) as PrototypeStudentMasterBatchRecord[];
  await transactionDone(transaction);

  const latestBatch = batches.sort((left, right) => right.postedAt.localeCompare(left.postedAt))[0];
  if (!latestBatch) {
    return null;
  }

  const summary: PrototypeStudentMasterBatchSummary = {
    batchId: latestBatch.batchId,
    conflictCount: latestBatch.conflictCount,
    createdCount: latestBatch.createdCount,
    duplicateCount: latestBatch.duplicateCount,
    enrollmentCount: latestBatch.enrollmentCount,
    fileName: latestBatch.fileName,
    postedAt: latestBatch.postedAt,
    recordCount: latestBatch.recordCount,
    sourceRowCount: latestBatch.sourceRowCount,
    status: latestBatch.status,
  };

  if (summary.status === "Posted") {
    const actualStudentCount = await countPrototypeStudentMasterStudents(db);
    if (actualStudentCount === 0) {
      const inconsistentSummary: PrototypeStudentMasterBatchSummary = {
        ...summary,
        status: "Inconsistent",
      };
      return inconsistentSummary;
    }
  }

  return summary;
}

export async function loadPrototypeStudentMasterExistingStudentIds() {
  const db = await openPrototypeStudentMasterDatabase();
  await initializePrototypeStudentMasterRuntime();
  return new Set(await getPrototypeStudentMasterStoredStudentIds(db));
}

export async function loadPrototypeFinanceStudentDetailsFromIndexedDb() {
  await initializePrototypeStudentMasterRuntime();
  const db = await openPrototypeStudentMasterDatabase();
  const students = await getPrototypeStudentMasterStoredStudents(db);
  return students;
}

export async function loadPrototypeFinanceStudentPage(
  page: number,
  pageSize: number,
) {
  const students = await loadPrototypeFinanceStudentDetailsFromIndexedDb();
  const start = Math.max(0, (page - 1) * pageSize);
  return {
    records: students.slice(start, start + pageSize),
    total: students.length,
  };
}

export type PrototypeStudentMasterPostOutcome = {
  batchId: string;
  actualStudentCount: number;
  conflictCount: number;
  createdCount: number;
  duplicateCount: number;
  existingCount: number;
  enrollmentCount: number;
  fileName: string;
  postedAt: string;
  recordCount: number;
  sourceRowCount: number;
};

export async function postPrototypeStudentMasterBatchToIndexedDb(
  input: {
    batchId: string;
    fileName: string;
    importedAt: string;
    rows: StudentMasterImportRow[];
    resolutions: Record<string, StudentMasterSavedResolution>;
  },
  options?: {
    onProgress?: (state: {
      processed: number;
      step: PrototypeStudentMasterPostingProgressStep;
      total: number;
    }) => void;
  },
) {
  patchPrototypeStudentMasterRuntimeState({
    error: null,
    posting: true,
    postingProcessed: 0,
    postingStep: "Preparing records",
    postingTotal: input.rows.length,
    warning: null,
  });

  try {
    const db = await openPrototypeStudentMasterDatabase();
    const existingStudentIds = await loadPrototypeStudentMasterExistingStudentIds();
    const existingStore: PrototypeStudentMasterStore = {
      auditEntries: [],
      postedBatches: [],
      postedStudents: Array.from(existingStudentIds).map((normalizedStudentId) => ({
        normalizedStudentId,
      } as PrototypeStudentMasterPostedRecord)),
    };
    const posting = buildPrototypeStudentMasterPosting(input, existingStore);
    const createdCount = posting.postedStudents.length;
    const transaction = db.transaction(
      [
        prototypeStudentMasterStoreNames.students,
        prototypeStudentMasterStoreNames.enrollments,
        prototypeStudentMasterStoreNames.studentImportBatches,
        prototypeStudentMasterStoreNames.studentImportSourceRows,
        prototypeStudentMasterStoreNames.conflictResolutions,
      ],
      "readwrite",
    );
    const studentStore = transaction.objectStore(prototypeStudentMasterStoreNames.students);
    const enrollmentStore = transaction.objectStore(prototypeStudentMasterStoreNames.enrollments);
    const batchStore = transaction.objectStore(prototypeStudentMasterStoreNames.studentImportBatches);
    const sourceRowStore = transaction.objectStore(prototypeStudentMasterStoreNames.studentImportSourceRows);
    const conflictStore = transaction.objectStore(prototypeStudentMasterStoreNames.conflictResolutions);

    const enrollmentRecords = posting.postedStudents.map((record) => createPostedEnrollmentRecord(record));

    options?.onProgress?.({ processed: 0, step: "Writing students", total: createdCount });
    patchPrototypeStudentMasterRuntimeState({ postingStep: "Writing students", postingTotal: createdCount });

    for (let index = 0; index < posting.postedStudents.length; index += 1) {
      const record = posting.postedStudents[index];
      await requestToPromise(studentStore.put(createPostedFinanceStudentDetail(record)));
      patchPrototypeStudentMasterRuntimeState({
        postingProcessed: index + 1,
      });
      options?.onProgress?.({ processed: index + 1, step: "Writing students", total: createdCount });
    }

    patchPrototypeStudentMasterRuntimeState({ postingStep: "Writing enrollments", postingProcessed: 0, postingTotal: enrollmentRecords.length });
    options?.onProgress?.({ processed: 0, step: "Writing enrollments", total: createdCount });

    for (let index = 0; index < enrollmentRecords.length; index += 1) {
      await requestToPromise(enrollmentStore.put(enrollmentRecords[index]));
      patchPrototypeStudentMasterRuntimeState({
        postingProcessed: index + 1,
      });
      options?.onProgress?.({ processed: index + 1, step: "Writing enrollments", total: createdCount });
    }

    const sourceRowCount = input.rows.length;
    let sourceProcessed = 0;
    for (const row of input.rows) {
      const resolution = input.resolutions[row.normalized.studentId || row.raw.studentId] ?? null;
      await requestToPromise(sourceRowStore.put(createSourceRowRecord(input.batchId, input.fileName, row, resolution)));
      sourceProcessed += 1;
      patchPrototypeStudentMasterRuntimeState({
        postingProcessed: sourceProcessed,
        postingStep: "Writing audit records",
        postingTotal: sourceRowCount,
      });
      options?.onProgress?.({ processed: sourceProcessed, step: "Writing audit records", total: sourceRowCount });
    }

    for (const [normalizedStudentId, resolution] of Object.entries(input.resolutions)) {
      await requestToPromise(conflictStore.put(createConflictResolutionRecord(input.batchId, normalizedStudentId, resolution)));
    }

    await requestToPromise(batchStore.put({
      batchId: input.batchId,
      conflictCount: Object.keys(input.resolutions).length,
      createdCount,
      duplicateCount: input.rows.filter((row) => row.duplicateInPrototypeDataset).length,
      fileName: input.fileName,
      importProfile: "Legacy Finance Student Master / Fee Setup Import",
      enrollmentCount: createdCount,
      postedAt: input.importedAt,
      recordCount: posting.postedStudents.length,
      sourceRowCount,
      status: "Posted",
    } as PrototypeStudentMasterBatchRecord));

    patchPrototypeStudentMasterRuntimeState({ postingStep: "Finalizing batch", postingProcessed: sourceRowCount, postingTotal: sourceRowCount });
    options?.onProgress?.({ processed: sourceRowCount, step: "Finalizing batch", total: sourceRowCount });

    await transactionDone(transaction);

    const postedStudentCount = await countPrototypeStudentMasterStudents(db);
    const enrollmentCount = await countPrototypeStudentMasterEnrollments(db);
    const batchCount = await countPrototypeStudentMasterBatches(db);
    const sourceRowCountActual = await countPrototypeStudentMasterSourceRows(db);
    const conflictResolutionCount = await countPrototypeStudentMasterConflictResolutions(db);
    const verificationSnapshot = {
      batchCount,
      conflictResolutionCount,
      enrollmentCount,
      sourceRowCountActual,
    };
    void verificationSnapshot;

    const verificationIds = new Set<string>();
    const representativeIds = posting.postedStudents.slice(0, 3).map((record) => record.normalizedStudentId);
    representativeIds.forEach((studentId) => verificationIds.add(studentId));

    const knownImportedStudentId = "LML/001/17";
    if (input.rows.some((row) => (row.normalized.studentId || row.raw.studentId).toUpperCase() === knownImportedStudentId)) {
      verificationIds.add(knownImportedStudentId);
    }

    for (const studentId of verificationIds) {
      const studentRecord = await getPrototypeStudentMasterStudentRecordById(db, studentId);
      if (!studentRecord) {
        throw new Error(`The posted Student Master batch could not be verified. Missing canonical student: ${studentId}.`);
      }
    }

    const currentBatchSummary = await loadLatestPrototypeStudentMasterBatchSummary(db);

    patchPrototypeStudentMasterRuntimeState({
      currentBatchSummary,
      error: null,
      initialized: true,
      lastUpdatedVersion: Date.now(),
      loading: false,
      migrationComplete: isPrototypeStudentMasterMigrationComplete(),
      postedStudentCount,
      posting: false,
      postingProcessed: sourceRowCount,
      postingStep: "Posting complete",
      postingTotal: sourceRowCount,
      warning: null,
    });
    options?.onProgress?.({ processed: sourceRowCount, step: "Posting complete", total: sourceRowCount });

    return {
      batchId: input.batchId,
      createdCount,
      actualStudentCount: postedStudentCount,
      conflictCount: Object.keys(input.resolutions).length,
      duplicateCount: input.rows.filter((row) => row.duplicateInPrototypeDataset).length,
      existingCount: existingStudentIds.size,
      enrollmentCount: createdCount,
      fileName: input.fileName,
      postedAt: input.importedAt,
      recordCount: posting.postedStudents.length,
      sourceRowCount,
    } satisfies PrototypeStudentMasterPostOutcome;
  } catch (error) {
    const message = error instanceof DOMException && error.name === "QuotaExceededError"
      ? "The browser could not store the complete prototype dataset. No records were posted."
      : error instanceof Error
        ? error.message
        : "The prototype Student Master batch could not be posted.";

    patchPrototypeStudentMasterRuntimeState({
      error: message,
      posting: false,
      postingStep: null,
      postingTotal: 0,
    });
    throw new Error(message);
  }
}

export function usePrototypeStudentMasterStore() {
  useEffect(() => {
    void initializePrototypeStudentMasterRuntime();
  }, []);

  const store = useSyncExternalStore(
    subscribePrototypeStudentMasterRuntime,
    getPrototypeStudentMasterRuntimeSnapshot,
    getPrototypeStudentMasterRuntimeServerSnapshot,
  );

  const refresh = useMemo(() => {
    return () => {
      void initializePrototypeStudentMasterRuntime();
    };
  }, []);

  return {
    refresh,
    store,
  };
}

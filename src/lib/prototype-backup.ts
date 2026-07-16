"use client";

import { openPrototypeIndexedDatabase, prototypeIndexedDbStoreNames } from "@/lib/imports/prototype-indexeddb-schema";
import type {
  PrototypeBackupCounts,
  PrototypeBackupDocument,
  PrototypeBackupPreview,
  PrototypeBackupRestoreResult,
} from "@/types/prototype-backup";

const backupFileName = "amc-erp-prototype-backup.json";
const backupKind = "AMC ERP Prototype Backup";
const backupVersion = 1 as const;
const archivedDemoStudentsStorageKey = "amc-erp:archived-demo-students";

type BackupStoreName = keyof PrototypeBackupDocument["stores"];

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

function normalizeArchivedDemoStudentIds(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function readArchivedDemoStudentIds() {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    return normalizeArchivedDemoStudentIds(JSON.parse(window.localStorage.getItem(archivedDemoStudentsStorageKey) ?? "[]"));
  } catch (error) {
    console.warn("Unable to read archived prototype student IDs from localStorage.", error);
    return [];
  }
}

function writeArchivedDemoStudentIds(ids: string[]) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    if (ids.length > 0) {
      window.localStorage.setItem(archivedDemoStudentsStorageKey, JSON.stringify(ids));
    } else {
      window.localStorage.removeItem(archivedDemoStudentsStorageKey);
    }
  } catch (error) {
    console.warn("Unable to persist archived prototype student IDs to localStorage.", error);
  }
}

function createEmptyCounts(): PrototypeBackupCounts {
  return {
    conflictResolutions: 0,
    enrollments: 0,
    paymentAllocations: 0,
    paymentImportBatches: 0,
    paymentImportIssues: 0,
    paymentImportSourceRows: 0,
    payments: 0,
    studentImportBatches: 0,
    studentImportSourceRows: 0,
    students: 0,
    totalRecords: 0,
  };
}

function getCountTotals(counts: PrototypeBackupCounts) {
  return Object.values(counts).reduce((sum, value) => sum + value, 0);
}

function getBackupStoreNames() {
  return [
    prototypeIndexedDbStoreNames.conflictResolutions,
    prototypeIndexedDbStoreNames.enrollments,
    prototypeIndexedDbStoreNames.paymentAllocations,
    prototypeIndexedDbStoreNames.paymentImportBatches,
    prototypeIndexedDbStoreNames.paymentImportIssues,
    prototypeIndexedDbStoreNames.paymentImportSourceRows,
    prototypeIndexedDbStoreNames.payments,
    prototypeIndexedDbStoreNames.studentImportBatches,
    prototypeIndexedDbStoreNames.studentImportSourceRows,
    prototypeIndexedDbStoreNames.students,
  ] as const;
}

function createStoreSnapshot<T>(items: T[]): T[] {
  return items.map((item) => ({ ...item }));
}

async function readStoreValues<T>(db: IDBDatabase, storeName: string) {
  const transaction = db.transaction(storeName, "readonly");
  const store = transaction.objectStore(storeName);
  const values = (await requestToPromise(store.getAll())) as T[];
  await transactionDone(transaction);
  return values;
}

async function writeStoreValues<T>(store: IDBObjectStore, values: T[]) {
  for (const value of values) {
    await requestToPromise(store.put(value as never));
  }
}

export function createPrototypeBackupFileName() {
  return backupFileName;
}

export async function createPrototypeBackupDocument() {
  const db = await openPrototypeIndexedDatabase();
  const [conflictResolutions, enrollments, paymentAllocations, paymentImportBatches, paymentImportIssues, paymentImportSourceRows, payments, studentImportBatches, studentImportSourceRows, students] = await Promise.all([
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.conflictResolutions),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.enrollments),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.paymentAllocations),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.paymentImportBatches),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.paymentImportIssues),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.paymentImportSourceRows),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.payments),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.studentImportBatches),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.studentImportSourceRows),
    readStoreValues<Array<Record<string, unknown>>[number]>(db, prototypeIndexedDbStoreNames.students),
  ]);

  return {
    application: "AMC ERP Prototype" as const,
    generatedAt: new Date().toISOString(),
    kind: backupKind as const,
    localStorage: {
      archivedDemoStudentIds: readArchivedDemoStudentIds(),
    },
    stores: {
      conflictResolutions: createStoreSnapshot(conflictResolutions),
      enrollments: createStoreSnapshot(enrollments),
      paymentAllocations: createStoreSnapshot(paymentAllocations),
      paymentImportBatches: createStoreSnapshot(paymentImportBatches),
      paymentImportIssues: createStoreSnapshot(paymentImportIssues),
      paymentImportSourceRows: createStoreSnapshot(paymentImportSourceRows),
      payments: createStoreSnapshot(payments),
      studentImportBatches: createStoreSnapshot(studentImportBatches),
      studentImportSourceRows: createStoreSnapshot(studentImportSourceRows),
      students: createStoreSnapshot(students),
    },
    version: backupVersion,
  } satisfies PrototypeBackupDocument;
}

export function summarizePrototypeBackupDocument(document: PrototypeBackupDocument): PrototypeBackupPreview {
  const counts: PrototypeBackupCounts = {
    conflictResolutions: document.stores.conflictResolutions.length,
    enrollments: document.stores.enrollments.length,
    paymentAllocations: document.stores.paymentAllocations.length,
    paymentImportBatches: document.stores.paymentImportBatches.length,
    paymentImportIssues: document.stores.paymentImportIssues.length,
    paymentImportSourceRows: document.stores.paymentImportSourceRows.length,
    payments: document.stores.payments.length,
    studentImportBatches: document.stores.studentImportBatches.length,
    studentImportSourceRows: document.stores.studentImportSourceRows.length,
    students: document.stores.students.length,
    totalRecords: 0,
  };

  counts.totalRecords = getCountTotals(counts) - counts.totalRecords;

  return {
    counts,
    generatedAt: document.generatedAt,
    hasExistingData: getCountTotals(counts) > 0,
    version: document.version,
  };
}

export function isPrototypeBackupDocument(value: unknown): value is PrototypeBackupDocument {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<PrototypeBackupDocument>;
  return (
    candidate.application === "AMC ERP Prototype" &&
    candidate.kind === backupKind &&
    candidate.version === backupVersion &&
    Boolean(candidate.generatedAt) &&
    Boolean(candidate.stores) &&
    typeof candidate.stores === "object"
  );
}

export function parsePrototypeBackupDocument(rawText: string) {
  const parsed = JSON.parse(rawText) as unknown;
  if (!isPrototypeBackupDocument(parsed)) {
    throw new Error("The selected file is not a valid AMC ERP prototype backup.");
  }

  return parsed;
}

export async function restorePrototypeBackupDocument(
  document: PrototypeBackupDocument,
  options?: {
    replaceExisting?: boolean;
  },
): Promise<PrototypeBackupRestoreResult> {
  const db = await openPrototypeIndexedDatabase();
  const backupStoreNames = getBackupStoreNames();
  const transaction = db.transaction([...backupStoreNames], "readwrite");

  const countsBeforeRestore = await Promise.all(
    backupStoreNames.map(async (storeName) => {
      const store = transaction.objectStore(storeName);
      return store.count();
    }),
  );

  if (!options?.replaceExisting && countsBeforeRestore.some((count) => count > 0)) {
    throw new Error("Existing prototype data was found. Confirm replacement before restoring the backup.");
  }

  for (const storeName of backupStoreNames) {
    const store = transaction.objectStore(storeName);
    await requestToPromise(store.clear());
  }

  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.conflictResolutions), document.stores.conflictResolutions);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.enrollments), document.stores.enrollments);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.paymentAllocations), document.stores.paymentAllocations);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportBatches), document.stores.paymentImportBatches);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportIssues), document.stores.paymentImportIssues);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.paymentImportSourceRows), document.stores.paymentImportSourceRows);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.payments), document.stores.payments);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.studentImportBatches), document.stores.studentImportBatches);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.studentImportSourceRows), document.stores.studentImportSourceRows);
  await writeStoreValues(transaction.objectStore(prototypeIndexedDbStoreNames.students), document.stores.students);

  await transactionDone(transaction);
  writeArchivedDemoStudentIds(document.localStorage.archivedDemoStudentIds);

  const counts: PrototypeBackupCounts = {
    conflictResolutions: document.stores.conflictResolutions.length,
    enrollments: document.stores.enrollments.length,
    paymentAllocations: document.stores.paymentAllocations.length,
    paymentImportBatches: document.stores.paymentImportBatches.length,
    paymentImportIssues: document.stores.paymentImportIssues.length,
    paymentImportSourceRows: document.stores.paymentImportSourceRows.length,
    payments: document.stores.payments.length,
    studentImportBatches: document.stores.studentImportBatches.length,
    studentImportSourceRows: document.stores.studentImportSourceRows.length,
    students: document.stores.students.length,
    totalRecords: 0,
  };

  counts.totalRecords = getCountTotals(counts) - counts.totalRecords;

  return {
    counts,
    generatedAt: document.generatedAt,
    restoredExistingData: countsBeforeRestore.some((count) => count > 0),
    version: document.version,
  };
}


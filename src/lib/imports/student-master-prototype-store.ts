"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import type { FinanceStudentDetail, FinanceStudentRecord } from "@/types/finance-students";
import type {
  PrototypeFinanceStudentDetail,
  PrototypeFinanceStudentRecord,
  PrototypeStudentMasterOriginalSourceValues,
  PrototypeStudentMasterPostedRecord,
  PrototypeStudentMasterPostingBatch,
  PrototypeStudentMasterStore,
} from "@/types/student-master-posting";
import type {
  StudentMasterImportRow,
  StudentMasterSavedResolution,
  StudentMasterStoredResolution,
} from "@/types/student-master";

const prototypeStudentMasterStoreKey = "amc-erp:prototype-student-master-store";
const PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT = createEmptyPrototypeStudentMasterStore();
const prototypeStudentMasterStoreListeners = new Set<() => void>();
let prototypeStudentMasterStoreInitialized = false;
let prototypeStudentMasterStoreSerializedSnapshot = JSON.stringify(PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT);
let prototypeStudentMasterStoreCurrentSnapshot = PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT;
let prototypeStudentMasterStoreStorageListenerAttached = false;

function createEmptyPrototypeStudentMasterStore(): PrototypeStudentMasterStore {
  return {
    auditEntries: [],
    postedBatches: [],
    postedStudents: [],
  };
}

function normalizePrototypeStudentMasterStore(value: unknown): PrototypeStudentMasterStore {
  if (!value || typeof value !== "object") {
    return createEmptyPrototypeStudentMasterStore();
  }

  const candidate = value as Partial<PrototypeStudentMasterStore>;

  return {
    auditEntries: Array.isArray(candidate.auditEntries) ? candidate.auditEntries : [],
    postedBatches: Array.isArray(candidate.postedBatches) ? candidate.postedBatches : [],
    postedStudents: Array.isArray(candidate.postedStudents) ? candidate.postedStudents : [],
  };
}

export function loadPrototypeStudentMasterStore() {
  if (typeof window === "undefined") {
    return PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT;
  }

  try {
    const raw = window.localStorage.getItem(prototypeStudentMasterStoreKey);
    if (!raw) {
      return PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT;
    }

    return normalizePrototypeStudentMasterStore(JSON.parse(raw));
  } catch (error) {
    console.warn("Unable to parse the prototype Student Master store. Falling back to the cached in-memory snapshot.", error);
    return PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT;
  }
}

function notifyPrototypeStudentMasterStoreListeners() {
  prototypeStudentMasterStoreListeners.forEach((listener) => listener());
}

function commitPrototypeStudentMasterStoreSnapshot(nextStore: PrototypeStudentMasterStore) {
  const nextSerializedSnapshot = JSON.stringify(nextStore);

  if (nextSerializedSnapshot === prototypeStudentMasterStoreSerializedSnapshot) {
    return false;
  }

  prototypeStudentMasterStoreCurrentSnapshot = nextStore;
  prototypeStudentMasterStoreSerializedSnapshot = nextSerializedSnapshot;
  return true;
}

function readPrototypeStudentMasterStoreFromStorage() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(prototypeStudentMasterStoreKey);
    if (!raw) {
      return null;
    }

    return normalizePrototypeStudentMasterStore(JSON.parse(raw));
  } catch (error) {
    console.warn("Unable to parse the prototype Student Master store from localStorage.", error);
    return null;
  }
}

function handlePrototypeStudentMasterStoreStorageEvent(event: StorageEvent) {
  if (event.storageArea !== window.localStorage || event.key !== prototypeStudentMasterStoreKey) {
    return;
  }

  if (event.newValue === prototypeStudentMasterStoreSerializedSnapshot) {
    return;
  }

  if (!event.newValue) {
    if (commitPrototypeStudentMasterStoreSnapshot(PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT)) {
      notifyPrototypeStudentMasterStoreListeners();
    }
    return;
  }

  try {
    const parsed = normalizePrototypeStudentMasterStore(JSON.parse(event.newValue));
    if (commitPrototypeStudentMasterStoreSnapshot(parsed)) {
      notifyPrototypeStudentMasterStoreListeners();
    }
  } catch (error) {
    console.warn("Unable to synchronize the prototype Student Master store from a storage event.", error);
  }
}

function initializePrototypeStudentMasterStore() {
  if (typeof window === "undefined" || prototypeStudentMasterStoreInitialized) {
    return;
  }

  prototypeStudentMasterStoreInitialized = true;

  const storedSnapshot = readPrototypeStudentMasterStoreFromStorage();
  if (storedSnapshot && commitPrototypeStudentMasterStoreSnapshot(storedSnapshot)) {
    notifyPrototypeStudentMasterStoreListeners();
  }

  if (!prototypeStudentMasterStoreStorageListenerAttached) {
    window.addEventListener("storage", handlePrototypeStudentMasterStoreStorageEvent);
    prototypeStudentMasterStoreStorageListenerAttached = true;
  }
}

export function savePrototypeStudentMasterStore(store: PrototypeStudentMasterStore) {
  if (typeof window === "undefined") {
    return;
  }

  if (!commitPrototypeStudentMasterStoreSnapshot(store)) {
    return;
  }

  window.localStorage.setItem(prototypeStudentMasterStoreKey, prototypeStudentMasterStoreSerializedSnapshot);
  notifyPrototypeStudentMasterStoreListeners();
}

function normalizeStudentMasterName(fullName: string) {
  return fullName.trim().replace(/\s+/g, " ");
}

function splitStudentMasterName(fullName: string) {
  const parts = normalizeStudentMasterName(fullName).split(" ").filter(Boolean);

  if (parts.length === 0) {
    return {
      firstName: "",
      lastName: "",
      middleName: "",
    };
  }

  if (parts.length === 1) {
    return {
      firstName: parts[0] ?? "",
      lastName: "",
      middleName: "",
    };
  }

  if (parts.length === 2) {
    return {
      firstName: parts[0] ?? "",
      lastName: parts[1] ?? "",
      middleName: "",
    };
  }

  const [firstName, ...rest] = parts;
  const lastName = rest.pop() ?? "";

  return {
    firstName: firstName ?? "",
    lastName,
    middleName: rest.join(" "),
  };
}

function normalizeStudentId(value: string) {
  return value.trim().replace(/\s+/g, "").replace(/\/+/g, "/").toUpperCase();
}

function buildOriginalSourceValues(row: StudentMasterImportRow): PrototypeStudentMasterOriginalSourceValues {
  return {
    branch: row.raw.branch,
    fullName: row.raw.fullName,
    grade: row.raw.grade,
    phone: row.raw.phone,
    studentCategory: row.raw.studentCategory,
    studentId: row.raw.studentId,
  };
}

function buildStoredStudentMasterResolution(
  resolution: StudentMasterSavedResolution | null,
): StudentMasterStoredResolution | null {
  if (!resolution) {
    return null;
  }

  return {
    decision: resolution.decision,
    duplicateGroupId: resolution.duplicateGroupId,
    reason: resolution.reason,
    reviewer: resolution.reviewer,
    reviewedAt: resolution.reviewedAt,
    reviewedFieldSelections: resolution.reviewedFieldSelections,
    sourceRowNumbers: resolution.sourceRowNumbers,
    status: resolution.status,
  };
}

function buildPostedStudentRecordBase(
  row: StudentMasterImportRow,
  resolution: StudentMasterSavedResolution | null,
  batchId: string,
  fileName: string,
): PrototypeStudentMasterPostedRecord {
  const normalizedStudentId = normalizeStudentId(row.normalized.studentId || row.raw.studentId);
  const fullName = normalizeStudentMasterName(row.normalized.fullName || row.nameSplit.proposedDisplayName || row.raw.fullName);
  const nameParts = splitStudentMasterName(fullName);

  return {
    amountDue: 0,
    amountPaid: 0,
    academicYear: "2018 E.C.",
    balance: 0,
    branch: row.normalized.branch || row.raw.branch,
    canonicalStudentId: normalizedStudentId,
    financialClearance: "Pending",
    firstName: nameParts.firstName,
    fullName,
    importBatchId: batchId,
    intakeSection: row.normalized.gradeIntakeSection || row.raw.grade,
    lastName: nameParts.lastName,
    legacyFeeCategory: row.raw.studentCategory || "Unassigned",
    middleName: nameParts.middleName,
    normalizedStudentId,
    originalSourceValues: buildOriginalSourceValues(row),
    phone: row.raw.phone,
    paymentStatus: "Not Yet Charged",
    program: row.normalized.gradeProgram || row.raw.grade,
    recordStatus: "Posted",
    resolutionApplied: buildStoredStudentMasterResolution(resolution),
    sourceFilename: fileName,
    sourceRow: row.sourceRowNumber,
    studentMasterImportBatch: batchId,
    rawStudentId: row.raw.studentId,
  };
}

export function buildStudentMasterPostingBatchId() {
  return `SMB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

type StudentMasterMergeFieldKey = "fullName" | "phone" | "program" | "intakeSection" | "branch" | "studentCategory";

function getSelectedSourceRow(
  field: StudentMasterMergeFieldKey,
  resolution: StudentMasterSavedResolution | null,
  rowA: StudentMasterImportRow,
  rowB: StudentMasterImportRow,
) {
  const selectedSource = resolution?.reviewedFieldSelections.find((item) => item.field === field)?.source ?? "Record A";
  return selectedSource === "Record B" ? rowB : rowA;
}

function mergeStudentMasterRows(
  rowA: StudentMasterImportRow,
  rowB: StudentMasterImportRow,
  resolution: StudentMasterSavedResolution,
): StudentMasterImportRow {
  const fullNameRow = getSelectedSourceRow("fullName", resolution, rowA, rowB);
  const phoneRow = getSelectedSourceRow("phone", resolution, rowA, rowB);
  const programRow = getSelectedSourceRow("program", resolution, rowA, rowB);
  const intakeSectionRow = getSelectedSourceRow("intakeSection", resolution, rowA, rowB);
  const branchRow = getSelectedSourceRow("branch", resolution, rowA, rowB);
  const studentCategoryRow = getSelectedSourceRow("studentCategory", resolution, rowA, rowB);

  const fullName = normalizeStudentMasterName(fullNameRow.raw.fullName || fullNameRow.normalized.fullName || rowA.raw.fullName);
  const phone = phoneRow.raw.phone || "";
  const program = programRow.normalized.gradeProgram || programRow.raw.grade || "";
  const intakeSection = intakeSectionRow.normalized.gradeIntakeSection || intakeSectionRow.raw.grade || "";
  const branch = branchRow.normalized.branch || branchRow.raw.branch || "";
  const studentCategory = studentCategoryRow.raw.studentCategory || "";
  const nameParts = splitStudentMasterName(fullName);

  return {
    ...rowA,
    duplicateInPrototypeDataset: rowA.duplicateInPrototypeDataset || rowB.duplicateInPrototypeDataset,
    nameSplit: {
      firstName: nameParts.firstName,
      middleName: nameParts.middleName,
      lastName: nameParts.lastName,
      partCount: nameParts.firstName || nameParts.middleName || nameParts.lastName ? fullName.split(" ").filter(Boolean).length : 0,
      proposedDisplayName: fullName,
    },
    notes: Array.from(new Set([...rowA.notes, ...rowB.notes])),
    proposedDestinationFields: rowA.proposedDestinationFields,
    raw: {
      branch,
      fullName,
      grade: program || intakeSection || rowA.raw.grade,
      phone,
      studentCategory,
      studentId: rowA.raw.studentId,
    },
    normalized: {
      branch,
      fullName,
      gradeIntakeSection: intakeSection,
      gradeProgram: program,
      studentId: rowA.normalized.studentId,
    },
    validationMessages: Array.from(new Set([...rowA.validationMessages, ...rowB.validationMessages])),
    validationResult:
      rowA.validationResult === "Error" || rowB.validationResult === "Error"
        ? "Error"
        : rowA.validationResult === "Warning" || rowB.validationResult === "Warning"
          ? "Warning"
          : "Valid",
  };
}

export function buildPrototypeStudentMasterPosting(
  input: {
    batchId: string;
    fileName: string;
    importedAt: string;
    rows: StudentMasterImportRow[];
    resolutions: Record<string, StudentMasterSavedResolution>;
  },
  existingStore: PrototypeStudentMasterStore,
) {
  const existingIds = new Set(existingStore.postedStudents.map((student) => student.normalizedStudentId));
  const postedStudents: PrototypeStudentMasterPostedRecord[] = [];
  const auditEntries: PrototypeStudentMasterPostingBatch["auditEntries"] = [];
  const rowsByNormalizedStudentId = new Map<string, StudentMasterImportRow[]>();

  for (const row of input.rows) {
    const canonicalStudentId = normalizeStudentId(row.normalized.studentId || row.raw.studentId);
    const currentRows = rowsByNormalizedStudentId.get(canonicalStudentId) ?? [];
    currentRows.push(row);
    rowsByNormalizedStudentId.set(canonicalStudentId, currentRows);
  }

  for (const [canonicalStudentId, groupRows] of rowsByNormalizedStudentId.entries()) {
    const resolution = input.resolutions[canonicalStudentId] ?? null;

    if (existingIds.has(canonicalStudentId)) {
      continue;
    }

    const primaryRow = groupRows[0] ?? null;
    const secondaryRow = groupRows[1] ?? primaryRow;

    if (!primaryRow) {
      continue;
    }

    if (groupRows.length > 1 && (!resolution || resolution.status === "Unresolved")) {
      continue;
    }

    let canonicalRow = primaryRow;

    if (groupRows.length > 1 && resolution) {
      if (resolution.decision === "Keep Record B") {
        canonicalRow = secondaryRow ?? primaryRow;
      } else if (resolution.decision === "Merge After Review") {
        canonicalRow = mergeStudentMasterRows(primaryRow, secondaryRow ?? primaryRow, resolution);
      } else if (resolution.decision === "Mark as Separate IDs Required" || resolution.decision === "Defer Resolution") {
        continue;
      }
    }

    const record = buildPostedStudentRecordBase(canonicalRow, resolution, input.batchId, input.fileName);

    postedStudents.push(record);
    auditEntries.push({
      batchId: input.batchId,
      canonicalStudentId: record.canonicalStudentId,
      importBatchId: record.importBatchId,
      originalSourceValues: record.originalSourceValues,
      rawStudentId: record.rawStudentId,
      reason: resolution?.reason ?? "Posted from the Student Master prototype batch.",
      reviewer: resolution?.reviewer ?? "AMC Staff / Finance Head",
      resolutionApplied: resolution?.decision ?? "Keep Record A",
      reviewedFieldSelections: resolution?.reviewedFieldSelections ?? [],
      reviewedAt: resolution?.reviewedAt ?? input.importedAt,
      sourceFilename: record.sourceFilename,
      sourceRow: record.sourceRow,
      normalizedStudentId: record.normalizedStudentId,
    });
  }

  const nextStore: PrototypeStudentMasterStore = {
    auditEntries: [...existingStore.auditEntries, ...auditEntries],
    postedBatches: [
      ...existingStore.postedBatches,
      {
        auditEntries,
        batchId: input.batchId,
        fileName: input.fileName,
        importProfile: "Legacy Finance Student Master / Fee Setup Import",
        postedAt: input.importedAt,
        recordCount: postedStudents.length,
      },
    ],
    postedStudents: [...existingStore.postedStudents, ...postedStudents],
  };

  return {
    auditEntries,
    nextStore,
    postedStudents,
  };
}

function buildPrototypeFinanceStudentRecordFromSeed(record: FinanceStudentRecord): PrototypeFinanceStudentRecord {
  return {
    ...record,
    canonicalStudentId: record.id,
    fullName: [record.firstName, record.middleName, record.lastName].filter(Boolean).join(" "),
    legacyFeeCategory: record.feeCategory,
    phone: "",
    recordStatus: "Seeded",
    studentMasterImportBatch: "Seed Student Data",
    rawStudentId: record.id,
    normalizedStudentId: record.id,
  };
}

function buildPrototypeFinanceStudentDetailFromRecord(
  record: PrototypeFinanceStudentRecord,
  seedDetail: FinanceStudentDetail | undefined,
): PrototypeFinanceStudentDetail {
  return {
    ...(seedDetail ?? {
      ...record,
      totalCharges: record.amountDue,
      totalPayments: record.amountPaid,
      penalties: 0,
      waivers: 0,
      ledger: [],
    }),
    ...record,
    canonicalStudentId: record.canonicalStudentId,
    fullName: record.fullName,
    legacyFeeCategory: record.legacyFeeCategory,
    phone: record.phone,
    recordStatus: record.recordStatus,
    studentMasterImportBatch: record.studentMasterImportBatch,
    sourceFilename: record.sourceFilename,
    sourceRow: record.sourceRow,
    rawStudentId: record.rawStudentId,
    normalizedStudentId: record.normalizedStudentId,
  };
}

export function buildPrototypeFinanceStudentDetails(
  seedDetails: FinanceStudentDetail[],
  seedRecords: FinanceStudentRecord[],
  store: PrototypeStudentMasterStore | null,
) {
  const recordsById = new Map<string, PrototypeFinanceStudentRecord>();
  const detailsById = new Map<string, FinanceStudentDetail>();

  for (const detail of seedDetails) {
    detailsById.set(detail.id, detail);
  }

  for (const seedRecord of seedRecords) {
    const prototypeSeedRecord = buildPrototypeFinanceStudentRecordFromSeed(seedRecord);
    recordsById.set(prototypeSeedRecord.canonicalStudentId, prototypeSeedRecord);
  }

  for (const postedRecord of store?.postedStudents ?? []) {
    const existing = recordsById.get(postedRecord.canonicalStudentId);
    const nextRecord: PrototypeFinanceStudentRecord = existing
      ? {
          ...existing,
          canonicalStudentId: postedRecord.canonicalStudentId,
          fullName: postedRecord.fullName,
          legacyFeeCategory: postedRecord.legacyFeeCategory,
          phone: postedRecord.phone,
          recordStatus: postedRecord.recordStatus,
          studentMasterImportBatch: postedRecord.studentMasterImportBatch,
          sourceFilename: postedRecord.sourceFilename,
          sourceRow: postedRecord.sourceRow,
          rawStudentId: postedRecord.rawStudentId,
          normalizedStudentId: postedRecord.normalizedStudentId,
          firstName: postedRecord.firstName || existing.firstName,
          middleName: postedRecord.middleName || existing.middleName,
          lastName: postedRecord.lastName || existing.lastName,
          program: postedRecord.program || existing.program,
          intakeSection: postedRecord.intakeSection || existing.intakeSection,
          branch: postedRecord.branch || existing.branch,
          feeCategory: postedRecord.legacyFeeCategory || existing.feeCategory,
        }
      : {
          amountDue: postedRecord.amountDue,
          amountPaid: postedRecord.amountPaid,
          balance: postedRecord.balance,
          branch: postedRecord.branch,
          canonicalStudentId: postedRecord.canonicalStudentId,
          firstName: postedRecord.firstName,
          fullName: postedRecord.fullName,
          intakeSection: postedRecord.intakeSection,
          legacyFeeCategory: postedRecord.legacyFeeCategory,
          lastName: postedRecord.lastName,
          middleName: postedRecord.middleName,
          phone: postedRecord.phone,
          paymentStatus: postedRecord.paymentStatus,
          program: postedRecord.program,
          financialClearance: postedRecord.financialClearance,
          id: postedRecord.canonicalStudentId,
          academicYear: postedRecord.academicYear,
          feeCategory: postedRecord.legacyFeeCategory,
          recordStatus: postedRecord.recordStatus,
          studentMasterImportBatch: postedRecord.studentMasterImportBatch,
          sourceFilename: postedRecord.sourceFilename,
          sourceRow: postedRecord.sourceRow,
          rawStudentId: postedRecord.rawStudentId,
          normalizedStudentId: postedRecord.normalizedStudentId,
        };

    recordsById.set(postedRecord.canonicalStudentId, nextRecord);
    if (!detailsById.has(postedRecord.canonicalStudentId)) {
      detailsById.set(postedRecord.canonicalStudentId, {
        ...nextRecord,
        totalCharges: postedRecord.amountDue,
        totalPayments: postedRecord.amountPaid,
        penalties: 0,
        waivers: 0,
        ledger: [],
      });
    } else {
      const existingDetail = detailsById.get(postedRecord.canonicalStudentId);
      if (existingDetail) {
        detailsById.set(postedRecord.canonicalStudentId, buildPrototypeFinanceStudentDetailFromRecord(nextRecord, existingDetail));
      }
    }
  }

  const records = Array.from(recordsById.values()).sort((left, right) => left.canonicalStudentId.localeCompare(right.canonicalStudentId));
  const details = records.map((record) => {
    const seedDetail = detailsById.get(record.canonicalStudentId);
    return buildPrototypeFinanceStudentDetailFromRecord(record, seedDetail);
  });

  return {
    details,
    records,
  };
}

export function createPrototypeStudentMasterStoreSnapshot(store: PrototypeStudentMasterStore | null) {
  return store ?? createEmptyPrototypeStudentMasterStore();
}

function subscribeToPrototypeStudentMasterStore(listener: () => void) {
  prototypeStudentMasterStoreListeners.add(listener);

  return () => {
    prototypeStudentMasterStoreListeners.delete(listener);
  };
}

function getPrototypeStudentMasterStoreSnapshot() {
  return prototypeStudentMasterStoreCurrentSnapshot;
}

function getPrototypeStudentMasterStoreServerSnapshot() {
  return PROTOTYPE_STUDENT_MASTER_SERVER_SNAPSHOT;
}

export function usePrototypeStudentMasterStore() {
  useEffect(() => {
    initializePrototypeStudentMasterStore();
  }, []);

  const store = useSyncExternalStore(
    subscribeToPrototypeStudentMasterStore,
    getPrototypeStudentMasterStoreSnapshot,
    getPrototypeStudentMasterStoreServerSnapshot,
  );

  const saveStore = useMemo(() => {
    return (nextStore: PrototypeStudentMasterStore) => {
      savePrototypeStudentMasterStore(nextStore);
    };
  }, []);

  return {
    saveStore,
    store,
  };
}

export const prototypeIndexedDbName = "AMCERPPrototypeDB";
export const prototypeIndexedDbVersion = 3;

export const prototypeIndexedDbStoreNames = {
  conflictResolutions: "conflictResolutions",
  enrollments: "enrollments",
  paymentAllocations: "paymentAllocations",
  paymentImportBatches: "paymentImportBatches",
  paymentImportIssues: "paymentImportIssues",
  paymentImportSourceRows: "paymentImportSourceRows",
  payments: "payments",
  studentImportBatches: "studentImportBatches",
  studentImportSourceRows: "studentImportSourceRows",
  students: "students",
} as const;

function ensureIndex(
  store: IDBObjectStore,
  name: string,
  keyPath: string | string[],
  options?: IDBIndexParameters,
) {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, options);
  }
}

function getOrCreateStore(
  db: IDBDatabase,
  transaction: IDBTransaction | null,
  name: string,
  options: IDBObjectStoreParameters,
) {
  return db.objectStoreNames.contains(name)
    ? transaction?.objectStore(name) ?? db.transaction(name, "readonly").objectStore(name)
    : db.createObjectStore(name, options);
}

export function configurePrototypeIndexedDbSchema(db: IDBDatabase, transaction: IDBTransaction | null = null) {
  const studentsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.students, {
    keyPath: "normalizedStudentId",
  });
  ensureIndex(studentsStore, "academicYear", "academicYear", { unique: false });
  ensureIndex(studentsStore, "program", "program", { unique: false });
  ensureIndex(studentsStore, "branch", "branch", { unique: false });
  ensureIndex(studentsStore, "paymentStatus", "paymentStatus", { unique: false });
  ensureIndex(studentsStore, "financialClearance", "financialClearance", { unique: false });
  ensureIndex(studentsStore, "recordStatus", "recordStatus", { unique: false });

  const enrollmentsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.enrollments, {
    keyPath: "enrollmentRecordId",
  });
  ensureIndex(enrollmentsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(enrollmentsStore, "batchId", "batchId", { unique: false });
  ensureIndex(enrollmentsStore, "academicYear", "academicYear", { unique: false });
  ensureIndex(enrollmentsStore, "program", "program", { unique: false });
  ensureIndex(enrollmentsStore, "branch", "branch", { unique: false });
  ensureIndex(enrollmentsStore, "postingStatus", "postingStatus", { unique: false });

  const studentBatchesStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.studentImportBatches, {
    keyPath: "batchId",
  });
  ensureIndex(studentBatchesStore, "postedAt", "postedAt", { unique: false });
  ensureIndex(studentBatchesStore, "status", "status", { unique: false });

  const studentSourceRowsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.studentImportSourceRows, {
    keyPath: "sourceRowKey",
  });
  ensureIndex(studentSourceRowsStore, "batchId", "batchId", { unique: false });
  ensureIndex(studentSourceRowsStore, "sourceRow", "sourceRow", { unique: false });
  ensureIndex(studentSourceRowsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(studentSourceRowsStore, "validationResult", "validationResult", { unique: false });

  const conflictResolutionsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.conflictResolutions, {
    keyPath: "resolutionId",
  });
  ensureIndex(conflictResolutionsStore, "batchId", "batchId", { unique: false });
  ensureIndex(conflictResolutionsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(conflictResolutionsStore, "status", "status", { unique: false });
  ensureIndex(conflictResolutionsStore, "decision", "decision", { unique: false });

  const paymentsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.payments, {
    autoIncrement: true,
    keyPath: "paymentId",
  });
  ensureIndex(paymentsStore, "transactionReference", "transactionReference", { unique: false });
  ensureIndex(paymentsStore, "merchantReference", "merchantReference", { unique: false });
  ensureIndex(paymentsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(paymentsStore, "normalizedStudentName", "normalizedStudentName", { unique: false });
  ensureIndex(paymentsStore, "normalizedBills", "normalizedBills", { unique: false });
  ensureIndex(paymentsStore, "amount", "amount", { unique: false });
  ensureIndex(paymentsStore, "paidOn", "paidOn", { unique: false });
  ensureIndex(paymentsStore, "academicYear", "academicYear", { unique: false });
  ensureIndex(paymentsStore, "paymentPeriod", "paymentPeriod", { unique: false });
  ensureIndex(paymentsStore, "compositeDuplicateKey", "compositeDuplicateKey", { unique: false });
  ensureIndex(paymentsStore, "fullLineFingerprint", "fullLineFingerprint", { unique: false });
  ensureIndex(paymentsStore, "importBatchId", "importBatchId", { unique: false });
  ensureIndex(paymentsStore, "postingStatus", "postingStatus", { unique: false });

  const paymentBatchesStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.paymentImportBatches, {
    keyPath: "batchId",
  });
  ensureIndex(paymentBatchesStore, "fileChecksum", "fileChecksum", { unique: false });
  ensureIndex(paymentBatchesStore, "importedAt", "importedAt", { unique: false });
  ensureIndex(paymentBatchesStore, "postingStatus", "postingStatus", { unique: false });
  ensureIndex(paymentBatchesStore, "importMode", "importMode", { unique: false });

  const paymentSourceRowsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.paymentImportSourceRows, {
    keyPath: "sourceRowKey",
  });
  ensureIndex(paymentSourceRowsStore, "batchId", "batchId", { unique: false });
  ensureIndex(paymentSourceRowsStore, "sourceRow", "sourceRow", { unique: false });
  ensureIndex(paymentSourceRowsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(paymentSourceRowsStore, "classification", "classification", { unique: false });

  const paymentAllocationsStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.paymentAllocations, {
    keyPath: "allocationId",
  });
  ensureIndex(paymentAllocationsStore, "paymentId", "paymentId", { unique: false });
  ensureIndex(paymentAllocationsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
  ensureIndex(paymentAllocationsStore, "academicYear", "academicYear", { unique: false });
  ensureIndex(paymentAllocationsStore, "paymentPeriod", "paymentPeriod", { unique: false });

  const paymentIssuesStore = getOrCreateStore(db, transaction, prototypeIndexedDbStoreNames.paymentImportIssues, {
    keyPath: "issueId",
  });
  ensureIndex(paymentIssuesStore, "batchId", "batchId", { unique: false });
  ensureIndex(paymentIssuesStore, "sourceRow", "sourceRow", { unique: false });
  ensureIndex(paymentIssuesStore, "issueType", "issueType", { unique: false });
  ensureIndex(paymentIssuesStore, "resolutionStatus", "resolutionStatus", { unique: false });
}

export function openPrototypeIndexedDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(prototypeIndexedDbName, prototypeIndexedDbVersion);

    request.onupgradeneeded = () => {
      configurePrototypeIndexedDbSchema(request.result, request.transaction);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open the prototype IndexedDB database."));
  });
}

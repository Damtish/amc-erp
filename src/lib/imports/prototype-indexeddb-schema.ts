export const prototypeIndexedDbName = "AMCERPPrototypeDB";
export const prototypeIndexedDbVersion = 2;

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

export function configurePrototypeIndexedDbSchema(db: IDBDatabase) {
  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.students)) {
    const studentsStore = db.createObjectStore(prototypeIndexedDbStoreNames.students, {
      keyPath: "normalizedStudentId",
    });
    ensureIndex(studentsStore, "academicYear", "academicYear", { unique: false });
    ensureIndex(studentsStore, "program", "program", { unique: false });
    ensureIndex(studentsStore, "branch", "branch", { unique: false });
    ensureIndex(studentsStore, "paymentStatus", "paymentStatus", { unique: false });
    ensureIndex(studentsStore, "financialClearance", "financialClearance", { unique: false });
    ensureIndex(studentsStore, "recordStatus", "recordStatus", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.enrollments)) {
    const enrollmentsStore = db.createObjectStore(prototypeIndexedDbStoreNames.enrollments, {
      keyPath: "enrollmentRecordId",
    });
    ensureIndex(enrollmentsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(enrollmentsStore, "batchId", "batchId", { unique: false });
    ensureIndex(enrollmentsStore, "academicYear", "academicYear", { unique: false });
    ensureIndex(enrollmentsStore, "program", "program", { unique: false });
    ensureIndex(enrollmentsStore, "branch", "branch", { unique: false });
    ensureIndex(enrollmentsStore, "postingStatus", "postingStatus", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.studentImportBatches)) {
    const batchesStore = db.createObjectStore(prototypeIndexedDbStoreNames.studentImportBatches, {
      keyPath: "batchId",
    });
    ensureIndex(batchesStore, "postedAt", "postedAt", { unique: false });
    ensureIndex(batchesStore, "status", "status", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.studentImportSourceRows)) {
    const sourceRowsStore = db.createObjectStore(prototypeIndexedDbStoreNames.studentImportSourceRows, {
      keyPath: "sourceRowKey",
    });
    ensureIndex(sourceRowsStore, "batchId", "batchId", { unique: false });
    ensureIndex(sourceRowsStore, "sourceRow", "sourceRow", { unique: false });
    ensureIndex(sourceRowsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(sourceRowsStore, "validationResult", "validationResult", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.conflictResolutions)) {
    const conflictResolutionsStore = db.createObjectStore(prototypeIndexedDbStoreNames.conflictResolutions, {
      keyPath: "resolutionId",
    });
    ensureIndex(conflictResolutionsStore, "batchId", "batchId", { unique: false });
    ensureIndex(conflictResolutionsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(conflictResolutionsStore, "status", "status", { unique: false });
    ensureIndex(conflictResolutionsStore, "decision", "decision", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.payments)) {
    const paymentsStore = db.createObjectStore(prototypeIndexedDbStoreNames.payments, {
      autoIncrement: true,
      keyPath: "paymentId",
    });
    ensureIndex(paymentsStore, "transactionReference", "transactionReference", { unique: false });
    ensureIndex(paymentsStore, "merchantReference", "merchantReference", { unique: false });
    ensureIndex(paymentsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(paymentsStore, "paidOn", "paidOn", { unique: false });
    ensureIndex(paymentsStore, "academicYear", "academicYear", { unique: false });
    ensureIndex(paymentsStore, "paymentPeriod", "paymentPeriod", { unique: false });
    ensureIndex(paymentsStore, "importBatchId", "importBatchId", { unique: false });
    ensureIndex(paymentsStore, "postingStatus", "postingStatus", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.paymentImportBatches)) {
    const batchesStore = db.createObjectStore(prototypeIndexedDbStoreNames.paymentImportBatches, {
      keyPath: "batchId",
    });
    ensureIndex(batchesStore, "fileChecksum", "fileChecksum", { unique: false });
    ensureIndex(batchesStore, "importedAt", "importedAt", { unique: false });
    ensureIndex(batchesStore, "postingStatus", "postingStatus", { unique: false });
    ensureIndex(batchesStore, "importMode", "importMode", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.paymentImportSourceRows)) {
    const sourceRowsStore = db.createObjectStore(prototypeIndexedDbStoreNames.paymentImportSourceRows, {
      keyPath: "sourceRowKey",
    });
    ensureIndex(sourceRowsStore, "batchId", "batchId", { unique: false });
    ensureIndex(sourceRowsStore, "sourceRow", "sourceRow", { unique: false });
    ensureIndex(sourceRowsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(sourceRowsStore, "classification", "classification", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.paymentAllocations)) {
    const allocationsStore = db.createObjectStore(prototypeIndexedDbStoreNames.paymentAllocations, {
      keyPath: "allocationId",
    });
    ensureIndex(allocationsStore, "paymentId", "paymentId", { unique: false });
    ensureIndex(allocationsStore, "normalizedStudentId", "normalizedStudentId", { unique: false });
    ensureIndex(allocationsStore, "academicYear", "academicYear", { unique: false });
    ensureIndex(allocationsStore, "paymentPeriod", "paymentPeriod", { unique: false });
  }

  if (!db.objectStoreNames.contains(prototypeIndexedDbStoreNames.paymentImportIssues)) {
    const issuesStore = db.createObjectStore(prototypeIndexedDbStoreNames.paymentImportIssues, {
      keyPath: "issueId",
    });
    ensureIndex(issuesStore, "batchId", "batchId", { unique: false });
    ensureIndex(issuesStore, "sourceRow", "sourceRow", { unique: false });
    ensureIndex(issuesStore, "issueType", "issueType", { unique: false });
    ensureIndex(issuesStore, "resolutionStatus", "resolutionStatus", { unique: false });
  }
}

export function openPrototypeIndexedDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(prototypeIndexedDbName, prototypeIndexedDbVersion);

    request.onupgradeneeded = () => {
      configurePrototypeIndexedDbSchema(request.result);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open the prototype IndexedDB database."));
  });
}

import type { ImportFileInfo, ImportHeaderMapping } from "@/types/imports";

export type LegacyDailyReceivedPaymentsImportStatus =
  | "New Transaction"
  | "Already Imported"
  | "Already Imported - Exact Reference Match"
  | "Already Imported - Composite Match"
  | "Potential Duplicate"
  | "Reference Conflict"
  | "Unmatched Student"
  | "Review Required"
  | "Zero Amount – Review Required"
  | "Error";

export type LegacyDailyReceivedPaymentsImportValidationResult = "Valid" | "Warning" | "Error";

export type LegacyDailyReceivedPaymentsImportWarningCode =
  | "missing-bills"
  | "phone-only-nine"
  | "phone-empty"
  | "phone-999"
  | "missing-references"
  | "zero-amount-review"
  | "legacy-month-spelling"
  | "recieved-status"
  | "student-id-normalized"
  | "registered-on-missing"
  | "historical-grade-context";

export type LegacyDailyReceivedPaymentsImportRawValues = {
  Bills: string;
  grade: string;
  merchantReference: string;
  name: string;
  paidOn: string;
  paymentStatus: string;
  phone: string;
  reference: string;
  registeredOn: string;
  studentId: string;
  totalAmount: string;
};

export type LegacyDailyReceivedPaymentsImportNormalizedValues = {
  academicYear: string;
  amount: number | null;
  billsPeriod: string;
  historicalGrade: string;
  merchantReference: string;
  name: string;
  paidOn: string;
  paymentStatus: string;
  phone: string;
  reference: string;
  registeredOn: string;
  studentId: string;
  paymentPeriod: string;
};

export type LegacyDailyReceivedPaymentsImportRow = {
  classification: LegacyDailyReceivedPaymentsImportStatus;
  duplicateKey: string;
  notes: string[];
  raw: LegacyDailyReceivedPaymentsImportRawValues;
  normalized: LegacyDailyReceivedPaymentsImportNormalizedValues;
  sourceRowNumber: number;
  studentMatched: boolean;
  studentMatchResult: "Matched Student" | "Unmatched Student" | "Ambiguous Student Match" | "Student Identity Conflict";
  validationResult: LegacyDailyReceivedPaymentsImportValidationResult;
  warningCodes: LegacyDailyReceivedPaymentsImportWarningCode[];
};

export type LegacyDailyReceivedPaymentsImportSummary = {
  alreadyImportedRows: number;
  alreadyImportedTotal: number;
  difference: number;
  errorRows: number;
  importableRows: number;
  importableTotal: number;
  matchedStudentRows: number;
  missingBillsRows: number;
  missingReferenceRows: number;
  newRows: number;
  newTotal: number;
  potentialDuplicateRows: number;
  processedRows: number;
  rawRegisteredOnMissingRows: number;
  referenceConflictRows: number;
  reviewRequiredRows: number;
  reviewRequiredTotal: number;
  sourceRows: number;
  sourceTotal: number;
  totalAmount: number;
  zeroAmountRows: number;
  paymentDateRangeStart: string;
  paymentDateRangeEnd: string;
  paymentPeriodCounts: Array<{ count: number; period: string; academicYear: string }>;
  uniqueMerchantReferences: number;
  uniqueStudentIds: number;
  uniqueTransactionReferences: number;
  unmatchedStudentRows: number;
  warningRows: number;
};

export type LegacyDailyReceivedPaymentsImportParseResult = {
  fileInfo: ImportFileInfo & {
    importProfile: "Legacy Daily Received Payments Import" | "Unknown Import Format";
  };
  headerMapping: ImportHeaderMapping | null;
  rows: LegacyDailyReceivedPaymentsImportRow[];
  summary: LegacyDailyReceivedPaymentsImportSummary;
  warnings: string[];
};

export type LegacyDailyRangeReceivedTransactionImportStatus = LegacyDailyReceivedPaymentsImportStatus;
export type LegacyDailyRangeReceivedTransactionRawValues = LegacyDailyReceivedPaymentsImportRawValues;
export type LegacyDailyRangeReceivedTransactionNormalizedValues = LegacyDailyReceivedPaymentsImportNormalizedValues;
export type LegacyDailyRangeReceivedTransactionRow = LegacyDailyReceivedPaymentsImportRow;
export type LegacyDailyRangeReceivedTransactionSummary = LegacyDailyReceivedPaymentsImportSummary;
export type LegacyDailyRangeReceivedTransactionParseResult = LegacyDailyReceivedPaymentsImportParseResult;

export type LegacyDailyReceivedPaymentsImportMode =
  | "Historical Received-Payment Migration"
  | "Daily Received-Payment Import";

export type LegacyDailyReceivedPaymentsImportStudentSourceKind =
  | "Committed Student Master"
  | "Prototype Demo Data"
  | "Unvalidated Reference";

export type LegacyDailyReceivedPaymentsImportSignature = {
  academicYear: string;
  amountText: string;
  billsPeriod: string;
  compositeDuplicateKey: string;
  fullLineFingerprint: string;
  normalizedBills: string;
  historicalGrade: string;
  merchantReference: string;
  paidOnCanonical: string;
  paidOn: string;
  paymentStatus: string;
  reference: string;
  studentId: string;
  studentName: string;
};

export type LegacyDailyReceivedPaymentsImportKnownStudent = {
  fullName: string;
  sourceKind: LegacyDailyReceivedPaymentsImportStudentSourceKind;
  studentId: string;
};

export type LegacyDailyReceivedPaymentsImportHistorySnapshot = {
  batchKeys: string[];
  compositeKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  fingerprintKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  merchantReferenceKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  transactionReferenceKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
  fullLineFingerprintKeys: Array<[string, LegacyDailyReceivedPaymentsImportSignature]>;
};

export type LegacyDailyReceivedPaymentPostingStatus =
  | "Draft"
  | "Reading File"
  | "Validating"
  | "Review Required"
  | "Reconciliation Required"
  | "Ready to Submit"
  | "Awaiting Approval"
  | "Approved"
  | "Posting"
  | "Posted"
  | "Rejected"
  | "Rolled Back";

export type LegacyDailyReceivedPaymentRecord = {
  academicYear: string;
  amount: number;
  amountText: string;
  batchId: string;
  classification: LegacyDailyReceivedPaymentsImportStatus;
  fileChecksum: string;
  historicalGrade: string;
  importBatchId: string;
  importMode: LegacyDailyReceivedPaymentsImportMode;
  compositeDuplicateKey: string;
  merchantReference: string;
  normalizedPaymentStatus: string;
  normalizedBills: string;
  normalizedStudentId: string;
  normalizedStudentName: string;
  fullLineFingerprint: string;
  paidOn: string;
  paymentId?: number;
  paymentPeriod: string;
  raw: LegacyDailyReceivedPaymentsImportRawValues;
  normalized: LegacyDailyReceivedPaymentsImportNormalizedValues;
  postingStatus: LegacyDailyReceivedPaymentPostingStatus;
  rawBills: string;
  rawPaymentStatus: string;
  rawStudentId: string;
  sourceFilename: string;
  sourceRow: number;
  sourceRowKey?: string;
  studentMatchResult: LegacyDailyReceivedPaymentsImportRow["studentMatchResult"];
  validationResult: LegacyDailyReceivedPaymentsImportRow["validationResult"];
  warningCodes: LegacyDailyReceivedPaymentsImportWarningCode[];
  notes: string[];
  transactionReference: string;
};

export type LegacyDailyReceivedPaymentAllocationRecord = {
  academicYear: string;
  allocationId: string;
  amount: number;
  batchId: string;
  fileChecksum: string;
  importBatchId: string;
  normalizedStudentId: string;
  paidOn: string;
  paymentId: number;
  paymentPeriod: string;
  postingStatus: LegacyDailyReceivedPaymentPostingStatus;
  sourceRow: number;
};

export type LegacyDailyReceivedPaymentIssueRecord = {
  batchId: string;
  issueId: string;
  issueType: string;
  message: string;
  normalizedStudentId: string;
  resolutionStatus: "Open" | "Acknowledged" | "Resolved";
  sourceRow: number;
  severity: "warning" | "error";
};

export type LegacyDailyReceivedPaymentBatchRecord = {
  academicYear: string;
  alreadyImportedRows: number;
  alreadyImportedTotal: number;
  batchId: string;
  approvalAuthority: "President" | "Vice President" | "CEO";
  collectedAt?: string;
  difference: number;
  errorRows: number;
  fileChecksum: string;
  fileName: string;
  generatedBy: string;
  importMode: LegacyDailyReceivedPaymentsImportMode;
  importableRows: number;
  importableTotal: number;
  importedAt: string;
  matchedStudentRows: number;
  newRows: number;
  newTotal: number;
  paymentCount: number;
  paymentDateRangeEnd: string;
  paymentDateRangeStart: string;
  postingStatus: LegacyDailyReceivedPaymentPostingStatus;
  processedRows: number;
  referenceConflictRows: number;
  reviewRequiredRows: number;
  reviewRequiredTotal: number;
  sourceRows: number;
  sourceTotal: number;
  totalAmount: number;
  uniqueMerchantReferences: number;
  uniqueStudentIds: number;
  uniqueTransactionReferences: number;
  unmatchedStudentRows: number;
  warningRows: number;
  zeroAmountRows: number;
};

export type LegacyDailyReceivedPaymentBatchOutcome = {
  batchId: string;
  createdCount: number;
  existingCount: number;
  fileName: string;
  importedAt: string;
  postedAmount: number;
  paymentCount: number;
  recordCount: number;
  sourceRowCount: number;
};

export type LegacyDailyReceivedPaymentsExecutiveTrendPoint = {
  amount: number;
  date: string;
  postedTransactionCount: number;
  uniqueStudentCount: number;
};

export type LegacyDailyReceivedPaymentsExecutiveBreakdownPoint = {
  amount: number;
  count: number;
  label: string;
};

export type LegacyDailyReceivedPaymentsExecutiveReport = {
  collectionByBranch: LegacyDailyReceivedPaymentsExecutiveBreakdownPoint[];
  collectionByPaymentPeriod: LegacyDailyReceivedPaymentsExecutiveBreakdownPoint[];
  collectionByProgram: LegacyDailyReceivedPaymentsExecutiveBreakdownPoint[];
  dailyCollectionTrend: LegacyDailyReceivedPaymentsExecutiveTrendPoint[];
  fullyPaidStudents: number;
  generatedAt: string;
  importBatchesAwaitingReview: number;
  notPaidStudents: number;
  notYetChargedStudents: number;
  partiallyPaidStudents: number;
  postedTransactionCount: number;
  referenceConflicts: number;
  totalCollectedAmount: number;
  uniqueStudentsWhoPaid: number;
  unmatchedPayments: number;
};

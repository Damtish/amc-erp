import type { ImportFileInfo, ImportHeaderMapping } from "@/types/imports";

export type LegacyDailyReceivedPaymentsImportStatus =
  | "New Transaction"
  | "Already Imported"
  | "Potential Duplicate"
  | "Reference Conflict"
  | "Unmatched Student"
  | "Error";

export type LegacyDailyReceivedPaymentsImportValidationResult = "Valid" | "Warning" | "Error";

export type LegacyDailyReceivedPaymentsImportWarningCode =
  | "missing-bills"
  | "phone-only-nine"
  | "phone-empty"
  | "phone-999"
  | "missing-references"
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
  studentMatchResult: "Matched Student" | "Unmatched Student" | "Student Identity Conflict";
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
  reviewRequiredTotal: number;
  sourceRows: number;
  sourceTotal: number;
  totalAmount: number;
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

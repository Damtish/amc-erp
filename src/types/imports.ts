import type { FinanceImportProfileName } from "@/lib/imports/finance-import-profiles";

export type ImportSourceFileKind = "xlsx" | "xls" | "csv" | "unknown";

export type ImportProfileName = FinanceImportProfileName | "Unknown Import Format";

export type ImportRowStatus = "Valid" | "Warning" | "Error" | "Duplicate";

export type ImportBatchStatus =
  | "Draft"
  | "Validating"
  | "Validation Failed"
  | "Ready for Review"
  | "Submitted"
  | "Awaiting Finance Approval"
  | "Approved"
  | "Posted"
  | "Rejected";

export type ImportPreviewFilter = "All" | "Valid" | "Warnings" | "Errors" | "Duplicates";

export type ImportValidationSeverity = "warning" | "error";

export type PeriodicPaymentWarningCode =
  | "phone-value"
  | "missing-source-date"
  | "student-id-normalized"
  | "student-id-prefix"
  | "legacy-grade-format"
  | "extra-columns"
  | "duplicate-source"
  | "duplicate-prototype";

export type PeriodicPaymentWarningSummaryItem = {
  code: PeriodicPaymentWarningCode;
  description: string;
  label: string;
  rowCount: number;
  rowNumbers: number[];
};

export type ImportValidationIssue = {
  code: string;
  message: string;
  severity: ImportValidationSeverity;
};

export type ImportHeaderMapping = Record<string, string>;

export type ImportFileInfo = {
  checksum: string;
  detectedFormat: ImportSourceFileKind;
  fileName: string;
  fileSize: number;
  importProfile: ImportProfileName;
  uploadTimestamp: string;
  worksheetNames: string[];
  headerMapping: ImportHeaderMapping | null;
};

export type ImportWorksheetRow = {
  extraColumns: Array<{ label: string; value: string }>;
  rawColumns: Record<string, string>;
  sheetName: string;
  sourceRowNumber: number;
};

export type PeriodicPaymentRawValues = {
  amount: string;
  date: string;
  feeCategory: string;
  grade: string;
  phone: string;
  paymentPeriod: string;
  sourceStatus: string;
  student: string;
  studentId: string;
};

export type PeriodicPaymentNormalizedValues = {
  amount: number | null;
  amountText: string;
  date: string;
  paymentPeriod: string;
  studentId: string;
  studentName: string;
  sourceStatus: string;
};

export type PeriodicPaymentImportRow = ImportWorksheetRow & {
  duplicateInPrototypeDataset: boolean;
  duplicateInSourceFile: boolean;
  legacyGrade: string;
  notes: string[];
  normalized: PeriodicPaymentNormalizedValues;
  proposedDestinationFields: Array<{ label: string; value: string }>;
  raw: PeriodicPaymentRawValues;
  warningCodes: PeriodicPaymentWarningCode[];
  validationMessages: string[];
  validationResult: ImportRowStatus;
};

export type ImportValidationSummary = {
  blockingRows: number;
  difference: number;
  duplicateRows: number;
  errorRows: number;
  importableRows: number;
  importableTotal: number;
  missingRows: number;
  processedRows: number;
  sourceRows: number;
  sourceTotal: number;
  validRows: number;
  warningRows: number;
};

export type PeriodicPaymentImportParseResult = {
  fileInfo: ImportFileInfo;
  rows: PeriodicPaymentImportRow[];
  warnings: string[];
};

export type ImportBatchResult = {
  batchId: string;
  fileInfo: ImportFileInfo;
  reconciliationStatus: "Import Blocked" | "Review Required" | "Ready to Reconcile" | "Ready to Submit";
  rows: PeriodicPaymentImportRow[];
  warningSummary: PeriodicPaymentWarningSummaryItem[];
  summary: ImportValidationSummary;
  warningsAcknowledged: boolean;
  reconciliationConfirmed: boolean;
  blockingReasons: string[];
};

export type ImportBatchSubmissionRecord = {
  batchId: string;
  fileName: string;
  importProfile: ImportProfileName;
  recordCount: number;
  submittedAt: string;
  submittedBy: string;
  status: "Awaiting Finance Approval";
  totalAmount: number;
};

export type ImportAuditEvent = {
  acceptedRowCount: number;
  batchId: string;
  checksum: string;
  duplicateCount: number;
  errorCount: number;
  importProfile: ImportProfileName;
  importTotal: number;
  originalFileName: string;
  sourceRowCount: number;
  sourceTotal: number;
  submissionStatus: ImportBatchStatus;
  timestamp: string;
  uploader: string;
  warningCount: number;
};

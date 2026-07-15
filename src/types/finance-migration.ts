export type FinanceMigrationBatchType =
  | "Student Master Migration"
  | "Historical Fee Obligation Migration"
  | "Historical Received Transaction Migration"
  | "Ongoing Student Update"
  | "Ongoing Fee Obligation Import"
  | "Ongoing Received Transaction Import";

export type FinanceMigrationBatchStatus =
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

export type FinanceMigrationBatchSummary = {
  approvedBy: string;
  batchType: FinanceMigrationBatchType;
  createdAt: string;
  difference: number;
  duplicateRows: number;
  errors: number;
  existingRecords: number;
  fileType: string;
  filename: string;
  importProfile: string;
  importableTotal: number;
  newRecords: number;
  unmatchedStudents: number;
  processedRows: number;
  sourceRows: number;
  sourceTotal: number;
  status: FinanceMigrationBatchStatus;
  submittedBy: string;
  updatedAt: string;
  warnings: number;
};

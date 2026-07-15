import type { ImportFileInfo, ImportHeaderMapping } from "@/types/imports";

export const legacyStudentMasterImportProfileName = "Legacy Student Master Report" as const;
export const legacyFinanceStudentMasterFeeSetupImportProfileName = "Legacy Finance Student Master / Fee Setup Import" as const;

export type LegacyStudentMasterImportProfileName = typeof legacyStudentMasterImportProfileName;
export type LegacyFinanceStudentMasterFeeSetupImportProfileName = typeof legacyFinanceStudentMasterFeeSetupImportProfileName;
export type StudentMasterImportProfileName = LegacyFinanceStudentMasterFeeSetupImportProfileName;

export type StudentMasterNameSplit = {
  firstName: string;
  middleName: string;
  lastName: string;
  partCount: number;
  proposedDisplayName: string;
};

export type StudentMasterRawBranchClassification = "Mapped Branch" | "Legacy Branch Requires Mapping" | "Missing Branch";

export type StudentMasterMatchResult =
  | "New Student"
  | "Duplicate Row"
  | "Already Exists"
  | "Blocking Identity Conflict"
  | "Enrollment/Program Conflict"
  | "Potential Name Duplicate"
  | "Missing ID";

export type StudentMasterDuplicateGroupClassification =
  | "Duplicate Row"
  | "Already Exists"
  | "Blocking Identity Conflict"
  | "Enrollment/Program Conflict";

export type StudentMasterResolutionDecision =
  | "Keep Record A"
  | "Keep Record B"
  | "Merge After Review"
  | "Mark as Separate IDs Required"
  | "Defer Resolution";

export type StudentMasterResolutionStatus = "Resolved" | "Deferred" | "Unresolved";

export type StudentMasterReviewedFieldSelection = {
  field: "fullName" | "phone" | "program" | "intakeSection" | "branch" | "studentCategory";
  source: "Record A" | "Record B";
};

export type StudentMasterDuplicateGroup = {
  classification: StudentMasterDuplicateGroupClassification;
  normalizedStudentId: string;
  rowCount: number;
  rowNumbers: number[];
};

export type StudentMasterValidationResult = "Valid" | "Warning" | "Error" | "Duplicate";

export type StudentMasterImportRow = {
  duplicateInSourceFile: boolean;
  duplicateInPrototypeDataset: boolean;
  hasBranchColumn: boolean;
  matchResult: StudentMasterMatchResult;
  nameSplit: StudentMasterNameSplit;
  notes: string[];
  proposedDestinationFields: Array<{ label: string; value: string }>;
  raw: {
    branch: string;
    fullName: string;
    grade: string;
    phone: string;
    studentCategory: string;
    studentId: string;
  };
  normalized: {
    branch: string;
    fullName: string;
    gradeIntakeSection: string;
    gradeProgram: string;
    studentId: string;
  };
  rawBranchClassification: StudentMasterRawBranchClassification;
  sheetName: string;
  sourceRowNumber: number;
  validationMessages: string[];
  validationResult: StudentMasterValidationResult;
};

export type StudentMasterImportSummary = {
  blankNames: number;
  blankStudentIds: number;
  blockingRows: number;
  duplicateGroups: StudentMasterDuplicateGroup[];
  duplicateNormalizedIdGroups: number;
  duplicateRows: number;
  enrollmentConflicts: number;
  errorRows: number;
  existingStudents: number;
  identityConflicts: number;
  legacyBranchRequiresMappingRows: number;
  mappedBranchRows: number;
  missingBranchRows: number;
  missingIds: number;
  newStudents: number;
  phoneWarningRows: number;
  potentialNameDuplicates: number;
  processedRows: number;
  rowsNotImported: number;
  sourceRows: number;
  sourceSkippedRows: number;
  uniqueNormalizedStudentIds: number;
  uniqueRawStudentIds: number;
  unusualNamePartCountRows: number;
  warningRows: number;
};

export type StudentMasterSavedResolution = {
  decision: StudentMasterResolutionDecision;
  duplicateGroupId: string;
  originalSourceRecords: StudentMasterImportRow[];
  reviewedFieldSelections: StudentMasterReviewedFieldSelection[];
  reason: string;
  reviewedAt: string;
  reviewer: string;
  sourceRowNumbers: number[];
  status: StudentMasterResolutionStatus;
};

export type StudentMasterStoredResolution = {
  decision: StudentMasterSavedResolution["decision"];
  duplicateGroupId: string;
  reason: string;
  reviewer: string;
  reviewedAt: string;
  reviewedFieldSelections: StudentMasterReviewedFieldSelection[];
  sourceRowNumbers: number[];
  status: StudentMasterResolutionStatus;
};

export type StudentMasterPostedStudentRecord = {
  amountDue: number;
  amountPaid: number;
  academicYear: string;
  balance: number;
  branch: string;
  canonicalStudentId: string;
  financialClearance: "Active" | "Inactive" | "Pending";
  firstName: string;
  fullName: string;
  importBatchId: string;
  intakeSection: string;
  lastName: string;
  legacyFeeCategory: string;
  middleName: string;
  normalizedStudentId: string;
  originalSourceValues: {
    branch: string;
    fullName: string;
    grade: string;
    phone: string;
    studentCategory: string;
    studentId: string;
  };
  phone: string;
  paymentStatus: "Fully Paid" | "Partially Paid" | "Not Paid" | "Pending Verification" | "Not Yet Charged";
  program: string;
  recordStatus: "Seeded" | "Posted" | "Updated";
  resolutionApplied: StudentMasterStoredResolution | null;
  sourceFilename: string;
  sourceRow: number;
  studentMasterImportBatch: string;
  rawStudentId: string;
};

export type StudentMasterPostingAuditEntry = {
  batchId: string;
  canonicalStudentId: string;
  importBatchId: string;
  originalSourceValues: StudentMasterPostedStudentRecord["originalSourceValues"];
  rawStudentId: string;
  reason: string;
  reviewer: string;
  resolutionApplied: StudentMasterSavedResolution["decision"];
  reviewedFieldSelections: StudentMasterReviewedFieldSelection[];
  reviewedAt: string;
  sourceFilename: string;
  sourceRow: number;
  normalizedStudentId: string;
};

export type StudentMasterPrototypeStore = {
  auditEntries: StudentMasterPostingAuditEntry[];
  postedStudents: StudentMasterPostedStudentRecord[];
  postedBatches: Array<{
    auditEntries: StudentMasterPostingAuditEntry[];
    batchId: string;
    fileName: string;
    importProfile: string;
    postedAt: string;
    recordCount: number;
  }>;
};

export type StudentMasterImportParseResult = {
  fileInfo: ImportFileInfo;
  headerMapping: ImportHeaderMapping | null;
  rows: StudentMasterImportRow[];
  summary: StudentMasterImportSummary;
  warnings: string[];
};

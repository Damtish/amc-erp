import type { FinanceStudentDetail, FinanceStudentRecord } from "@/types/finance-students";
import type { StudentMasterSavedResolution, StudentMasterStoredResolution } from "@/types/student-master";

export type PrototypeStudentMasterRecordStatus = "Seeded" | "Posted" | "Updated";

export type PrototypeFinanceStudentRecord = FinanceStudentRecord & {
  canonicalStudentId: string;
  fullName: string;
  legacyFeeCategory: string;
  phone: string;
  recordStatus: PrototypeStudentMasterRecordStatus;
  studentMasterImportBatch: string;
  sourceFilename?: string;
  sourceRow?: number;
  rawStudentId?: string;
  normalizedStudentId?: string;
};

export type PrototypeFinanceStudentDetail = FinanceStudentDetail & {
  canonicalStudentId: string;
  fullName: string;
  legacyFeeCategory: string;
  phone: string;
  recordStatus: PrototypeStudentMasterRecordStatus;
  studentMasterImportBatch: string;
  sourceFilename?: string;
  sourceRow?: number;
  rawStudentId?: string;
  normalizedStudentId?: string;
};

export type PrototypeStudentMasterOriginalSourceValues = {
  branch: string;
  fullName: string;
  grade: string;
  phone: string;
  studentCategory: string;
  studentId: string;
};

export type PrototypeStudentMasterPostedRecord = {
  amountDue: number;
  amountPaid: number;
  academicYear: string;
  balance: number;
  branch: string;
  canonicalStudentId: string;
  financialClearance: PrototypeFinanceStudentRecord["financialClearance"];
  firstName: string;
  fullName: string;
  importBatchId: string;
  intakeSection: string;
  lastName: string;
  legacyFeeCategory: string;
  middleName: string;
  normalizedStudentId: string;
  originalSourceValues: PrototypeStudentMasterOriginalSourceValues;
  phone: string;
  paymentStatus: PrototypeFinanceStudentRecord["paymentStatus"];
  program: string;
  recordStatus: PrototypeStudentMasterRecordStatus;
  resolutionApplied: StudentMasterStoredResolution | null;
  sourceFilename: string;
  sourceRow: number;
  studentMasterImportBatch: string;
  rawStudentId: string;
};

export type PrototypeStudentMasterPostingBatch = {
  auditEntries: Array<{
    batchId: string;
    canonicalStudentId: string;
    importBatchId: string;
    originalSourceValues: PrototypeStudentMasterOriginalSourceValues;
    rawStudentId: string;
    reason: string;
    reviewer: string;
    resolutionApplied: StudentMasterSavedResolution["decision"];
    reviewedFieldSelections: StudentMasterSavedResolution["reviewedFieldSelections"];
    reviewedAt: string;
    sourceFilename: string;
    sourceRow: number;
    normalizedStudentId: string;
  }>;
  batchId: string;
  fileName: string;
  importProfile: string;
  postedAt: string;
  recordCount: number;
};

export type PrototypeStudentMasterStore = {
  auditEntries: PrototypeStudentMasterPostingBatch["auditEntries"];
  postedBatches: PrototypeStudentMasterPostingBatch[];
  postedStudents: PrototypeStudentMasterPostedRecord[];
};

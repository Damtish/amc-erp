import type {
  LegacyDailyReceivedPaymentAllocationRecord,
  LegacyDailyReceivedPaymentBatchRecord,
  LegacyDailyReceivedPaymentIssueRecord,
  LegacyDailyReceivedPaymentRecord,
} from "@/types/received-transactions";
import type { PrototypeFinanceStudentDetail } from "@/types/student-master-posting";

export type PrototypeBackupVersion = 1;

export type PrototypeBackupStoreSnapshot = {
  conflictResolutions: Array<Record<string, unknown>>;
  enrollments: Array<Record<string, unknown>>;
  paymentAllocations: LegacyDailyReceivedPaymentAllocationRecord[];
  paymentImportBatches: LegacyDailyReceivedPaymentBatchRecord[];
  paymentImportIssues: LegacyDailyReceivedPaymentIssueRecord[];
  paymentImportSourceRows: LegacyDailyReceivedPaymentRecord[];
  payments: LegacyDailyReceivedPaymentRecord[];
  studentImportBatches: Array<Record<string, unknown>>;
  studentImportSourceRows: Array<Record<string, unknown>>;
  students: PrototypeFinanceStudentDetail[];
};

export type PrototypeBackupLocalStorageSnapshot = {
  archivedDemoStudentIds: string[];
};

export type PrototypeBackupDocument = {
  application: "AMC ERP Prototype";
  generatedAt: string;
  kind: "AMC ERP Prototype Backup";
  localStorage: PrototypeBackupLocalStorageSnapshot;
  stores: PrototypeBackupStoreSnapshot;
  version: PrototypeBackupVersion;
};

export type PrototypeBackupCounts = {
  conflictResolutions: number;
  enrollments: number;
  paymentAllocations: number;
  paymentImportBatches: number;
  paymentImportIssues: number;
  paymentImportSourceRows: number;
  payments: number;
  studentImportBatches: number;
  studentImportSourceRows: number;
  students: number;
  totalRecords: number;
};

export type PrototypeBackupPreview = {
  counts: PrototypeBackupCounts;
  generatedAt: string;
  hasExistingData: boolean;
  version: PrototypeBackupVersion;
};

export type PrototypeBackupRestoreResult = {
  counts: PrototypeBackupCounts;
  generatedAt: string;
  restoredExistingData: boolean;
  version: PrototypeBackupVersion;
};

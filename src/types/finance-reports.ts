import type { StudentFinancialClearance, StudentPaymentStatus } from "@/types/finance-students";

export type FinanceStudentExportRow = {
  studentId: string;
  fullName: string;
  program: string;
  intakeSection: string;
  branch: string;
  feeCategory: string;
  amountDue: number;
  amountPaid: number;
  balance: number;
  paymentStatus: StudentPaymentStatus;
  financialClearance: StudentFinancialClearance;
};

export type FinanceStudentsReportFilter = {
  label: string;
  value: string;
};

export type FinanceStudentsReportMetadata = {
  academicYear: string;
  appliedFilters: FinanceStudentsReportFilter[];
  branch: string;
  collegeName: string;
  exportPermission: "finance.reports.export";
  generatedAt: string;
  generatedBy: string;
  recordCount: number;
  reportName: string;
  title: string;
  totalAmountDue: number;
  totalAmountPaid: number;
  totalOutstandingBalance: number;
  userRole: string;
};

export type FinanceReportAuditEvent = {
  appliedFilters: FinanceStudentsReportFilter[];
  exportType: "Excel" | "PDF";
  recordCount: number;
  reportName: string;
  timestamp: string;
  userRole: string;
};

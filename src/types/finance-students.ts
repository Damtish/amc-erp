export type StudentFinancialClearance = "Active" | "Inactive" | "Pending";

export type StudentPaymentStatus =
  | "Fully Paid"
  | "Partially Paid"
  | "Not Paid"
  | "Pending Verification"
  | "Not Yet Charged"
  | "Payment Received"
  | "Multiple Payments Received"
  | "Payment Review Required";

export type FinanceStudentRecord = {
  id: string;
  academicYear: string;
  firstName: string;
  middleName: string;
  lastName: string;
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

export type FinanceLedgerEntry = {
  academicYear: string;
  period: string;
  baseFee: number;
  penalty: number;
  waiver: number;
  totalDue: number;
  paidAmount: number;
  balance: number;
  status: string;
  paidDate: string;
};

export type FinanceStudentDetail = FinanceStudentRecord & {
  totalCharges: number;
  totalPayments: number;
  penalties: number;
  waivers: number;
  ledger: FinanceLedgerEntry[];
};

export type FinanceStudentFilterOption = {
  value: string;
  label: string;
};

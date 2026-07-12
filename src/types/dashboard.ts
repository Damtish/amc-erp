export type DashboardMenuKey =
  | "dashboard"
  | "finance"
  | "registrar"
  | "approvals"
  | "reports"
  | "audit-log"
  | "settings";

export type SummaryCardTone = "amber" | "sky" | "emerald" | "rose" | "slate";

export type SummaryCard = {
  key: string;
  label: string;
  value: number;
  suffix?: string;
  detail: string;
  tone: SummaryCardTone;
  drillDownLabel: string;
};

export type MonthlyCollectionPoint = {
  month: string;
  expected: number;
  collected: number;
};

export type PaymentStatusSlice = {
  label: string;
  count: number;
  tone: SummaryCardTone;
};

export type RecentPayment = {
  date: string;
  studentId: string;
  student: string;
  paymentPeriod: string;
  amount: number;
  status: string;
  tone: SummaryCardTone;
};

export type PendingApproval = {
  requestType: string;
  studentId: string;
  requestedBy: string;
  submittedAt: string;
  currentStatus: string;
  approvalAuthority: "President" | "Vice President" | "CEO";
  reason: string;
  evidence: string;
  executiveResponse: string;
};

export type PendingApprovalAction = "View Request" | "Track Request";

export type FinancialAttentionItem = {
  label: string;
  detail: string;
  count: number;
  tone: SummaryCardTone;
};

export type DashboardPrototypeData = {
  academicYear: string;
  branch: string;
  summaryCards: SummaryCard[];
  monthlyCollections: MonthlyCollectionPoint[];
  paymentStatus: PaymentStatusSlice[];
  recentPayments: RecentPayment[];
  pendingApprovals: PendingApproval[];
  financialAttention: FinancialAttentionItem[];
};

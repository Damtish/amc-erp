export const legacyFinanceStudentMasterFeeSetupImportProfileName = "Legacy Finance Student Master / Fee Setup Import" as const;
export const legacyStudentMasterImportProfileName = "Legacy Student Master Report" as const;
export const periodicStudentPaymentImportProfileName = "Periodic Student Payment Import" as const;
export const legacyAllPaymentsImportProfileName = "Legacy All Payments / Received Transaction Import" as const;
export const legacyDailyReceivedPaymentsImportProfileName = "Legacy Daily Received Payments Import" as const;
export const legacyDailyRangeReceivedTransactionImportProfileName = legacyDailyReceivedPaymentsImportProfileName;

export const financeImportProfileNames = [
  legacyFinanceStudentMasterFeeSetupImportProfileName,
  periodicStudentPaymentImportProfileName,
  legacyAllPaymentsImportProfileName,
  legacyDailyReceivedPaymentsImportProfileName,
] as const;

export type FinanceImportProfileName = (typeof financeImportProfileNames)[number];

export type FinanceImportProfileDefinition = {
  name: FinanceImportProfileName;
  purpose: string;
  supportStatus: "supported" | "planned";
  expectedColumns?: readonly string[];
  optionalColumns?: readonly string[];
  notes: readonly string[];
};

export const financeImportProfiles: readonly FinanceImportProfileDefinition[] = [
  {
    name: legacyFinanceStudentMasterFeeSetupImportProfileName,
    purpose: "Defines who each student is before Finance obligations or transactions are matched.",
    supportStatus: "supported",
    expectedColumns: ["Name", "Phone", "Student Id", "Grade", "Branch", "Student Category"],
    optionalColumns: ["BRANCH"],
    notes: [
      "Creates one canonical student identity record per official Student ID.",
      "Keeps historical enrollment details separate from the student identity record.",
      "Branch values are preserved exactly and may require mapping.",
      "This is the official Student Master / Fee Setup import profile for the legacy workbook.",
    ],
  },
  {
    name: periodicStudentPaymentImportProfileName,
    purpose: "Defines what students owe through periodic payment or fee-obligation uploads.",
    supportStatus: "supported",
    expectedColumns: ["#", "Student", "Grade", "Student Id", "Phone", "Payment Period", "Amount", "Student Category", "Status", "Date"],
    notes: [
      "Matches existing Student Master records by normalized Student ID.",
      "Does not create new student identities automatically.",
      "The periodic payment template is not a student list.",
    ],
  },
  {
    name: legacyAllPaymentsImportProfileName,
    purpose: "Defines what payments were received from legacy cashbook or transaction exports.",
    supportStatus: "planned",
    notes: [
      "Will match existing Student Master records by normalized Student ID.",
      "Repeated payments are not duplicate students.",
      "Transaction duplicates must later be identified by transaction reference and merchant reference.",
    ],
  },
  {
    name: legacyDailyReceivedPaymentsImportProfileName,
    purpose: "Defines historical daily received payments exported from the legacy payment system.",
    supportStatus: "supported",
    expectedColumns: [
      "name",
      "phone",
      "paymentStatus",
      "studentId",
      "Bills",
      "grade",
      "reference",
      "merchantReference",
      "totalAmount",
      "registeredOn",
      "paidOn",
    ],
    notes: [
      "Matches existing Student Master records by normalized Student ID.",
      "Uses transaction reference and merchant reference to prevent duplicate posting.",
      "Supports XLSX, XLS, and CSV exports of the same legacy report.",
      "Cumulative overlapping exports are deduplicated safely across date ranges.",
      "Missing references and zero amounts remain visible for Finance review.",
      "Historical migration and ongoing daily imports use the same controls.",
    ],
  },
] as const;

export function getFinanceImportProfileDefinition(name: FinanceImportProfileName) {
  return financeImportProfiles.find((profile) => profile.name === name) ?? null;
}

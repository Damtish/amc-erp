import type { PrototypeFinanceStudentDetail } from "@/types/student-master-posting";
import type {
  LegacyDailyReceivedPaymentBatchRecord,
  LegacyDailyReceivedPaymentRecord,
  LegacyDailyReceivedPaymentsExecutiveBreakdownPoint,
  LegacyDailyReceivedPaymentsExecutiveReport,
} from "@/types/received-transactions";

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeStudentId(value: string) {
  return normalizeText(value).replace(/\s*\/\s*/g, "/").replace(/\s+/g, "").toUpperCase();
}

function createBreakdown(
  items: LegacyDailyReceivedPaymentRecord[],
  labelFor: (record: LegacyDailyReceivedPaymentRecord) => string,
): LegacyDailyReceivedPaymentsExecutiveBreakdownPoint[] {
  const map = new Map<string, { amount: number; count: number }>();

  for (const record of items) {
    const label = labelFor(record) || "Unassigned";
    const existing = map.get(label) ?? { amount: 0, count: 0 };
    existing.amount += record.amount;
    existing.count += 1;
    map.set(label, existing);
  }

  return Array.from(map.entries())
    .map(([label, value]) => ({
      label,
      amount: value.amount,
      count: value.count,
    }))
    .sort((left, right) => right.amount - left.amount || left.label.localeCompare(right.label));
}

function createTrend(items: LegacyDailyReceivedPaymentRecord[]) {
  const map = new Map<string, { amount: number; count: number; students: Set<string> }>();

  for (const record of items) {
    const date = record.paidOn || "Unknown";
    const existing = map.get(date) ?? { amount: 0, count: 0, students: new Set<string>() };
    existing.amount += record.amount;
    existing.count += 1;
    if (record.normalizedStudentId) {
      existing.students.add(record.normalizedStudentId);
    }
    map.set(date, existing);
  }

  return Array.from(map.entries())
    .map(([date, value]) => ({
      amount: value.amount,
      date,
      postedTransactionCount: value.count,
      uniqueStudentCount: value.students.size,
    }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

function createStudentLookup(students: PrototypeFinanceStudentDetail[]) {
  const lookup = new Map<string, PrototypeFinanceStudentDetail>();

  for (const student of students) {
    const candidateIds = [student.normalizedStudentId, student.canonicalStudentId, student.id]
      .filter((value): value is string => Boolean(value))
      .map((value) => normalizeStudentId(value));

    for (const candidateId of candidateIds) {
      lookup.set(candidateId, student);
    }
  }

  return lookup;
}

export function buildPrototypeDailyReceivedPaymentsExecutiveReport(input: {
  batches: LegacyDailyReceivedPaymentBatchRecord[];
  generatedAt: string;
  payments: LegacyDailyReceivedPaymentRecord[];
  sourceRows: LegacyDailyReceivedPaymentRecord[];
  students: PrototypeFinanceStudentDetail[];
}): LegacyDailyReceivedPaymentsExecutiveReport {
  const studentLookup = createStudentLookup(input.students);
  const uniqueStudentIds = new Set<string>();

  for (const record of input.payments) {
    if (record.normalizedStudentId) {
      uniqueStudentIds.add(record.normalizedStudentId);
    }
  }

  const totalCollectedAmount = input.payments.reduce((sum, record) => sum + record.amount, 0);
  const unmatchedPayments = input.sourceRows.filter((record) => record.classification === "Unmatched Student").length;
  const referenceConflicts = input.sourceRows.filter((record) => record.classification === "Reference Conflict").length;
  const importBatchesAwaitingReview = input.batches.filter(
    (batch) => batch.postingStatus !== "Posted" && batch.postingStatus !== "Rejected",
  ).length;

  const dailyCollectionTrend = createTrend(input.payments);
  const collectionByPaymentPeriod = createBreakdown(input.payments, (record) => {
    const period = normalizeText(record.paymentPeriod);
    const year = normalizeText(record.academicYear);
    return year ? `${period} ${year}` : period;
  });
  const collectionByProgram = createBreakdown(input.payments, (record) => {
    const student = studentLookup.get(normalizeStudentId(record.normalizedStudentId));
    return student?.program ?? "Unmatched Student";
  });
  const collectionByBranch = createBreakdown(input.payments, (record) => {
    const student = studentLookup.get(normalizeStudentId(record.normalizedStudentId));
    return student?.branch ?? "Unmatched Student";
  });

  const fullyPaidStudents = input.students.filter((student) => student.paymentStatus === "Fully Paid").length;
  const partiallyPaidStudents = input.students.filter((student) => student.paymentStatus === "Partially Paid").length;
  const notPaidStudents = input.students.filter((student) => student.paymentStatus === "Not Paid").length;
  const notYetChargedStudents = input.students.filter((student) => student.paymentStatus === "Not Yet Charged").length;

  return {
    collectionByBranch,
    collectionByPaymentPeriod,
    collectionByProgram,
    dailyCollectionTrend,
    fullyPaidStudents,
    generatedAt: input.generatedAt,
    importBatchesAwaitingReview,
    notPaidStudents,
    notYetChargedStudents,
    partiallyPaidStudents,
    postedTransactionCount: input.payments.length,
    referenceConflicts,
    totalCollectedAmount,
    uniqueStudentsWhoPaid: uniqueStudentIds.size,
    unmatchedPayments,
  };
}

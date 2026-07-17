import * as XLSX from "xlsx";

import { readCsvWorkbook } from "@/lib/imports/csv-utils";
import { detectWorkbookFormat } from "@/lib/imports/detect-workbook-format";
import {
  legacyDailyReceivedPaymentsImportProfileName,
} from "@/lib/imports/finance-import-profiles";
import type { ImportHeaderMapping, ImportSourceFileKind } from "@/types/imports";
import type {
  LegacyDailyReceivedPaymentsImportHistorySnapshot,
  LegacyDailyReceivedPaymentsImportKnownStudent,
  LegacyDailyReceivedPaymentsImportParseResult,
  LegacyDailyReceivedPaymentsImportRawValues,
  LegacyDailyReceivedPaymentsImportRow,
  LegacyDailyReceivedPaymentsImportStatus,
  LegacyDailyReceivedPaymentsImportSummary,
  LegacyDailyReceivedPaymentsImportWarningCode,
  LegacyDailyReceivedPaymentsImportSignature,
} from "@/types/received-transactions";

export { legacyDailyReceivedPaymentsImportProfileName };

const expectedColumns = [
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
] as const;

const destinationFieldLabels: Record<(typeof expectedColumns)[number], string> = {
  Bills: "Raw Payment Period and Academic Year",
  grade: "Historical Program/Class Context",
  merchantReference: "Merchant Reference",
  name: "Source Student Full Name",
  paidOn: "Payment Date",
  paymentStatus: "Raw Payment Status",
  phone: "Raw Phone",
  reference: "Transaction Reference",
  registeredOn: "Raw Registered Date",
  studentId: "Raw Student ID",
  totalAmount: "Amount Received",
};

const knownHeaderAliases: Record<string, (typeof expectedColumns)[number]> = {
  bills: "Bills",
  grade: "grade",
  merchantreference: "merchantReference",
  name: "name",
  paidon: "paidOn",
  paymentstatus: "paymentStatus",
  phone: "phone",
  reference: "reference",
  registeredon: "registeredOn",
  studentid: "studentId",
  totalamount: "totalAmount",
};

const monthOrder = [
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahisas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miyaziya",
  "Ginbot",
  "Sene",
  "Hamle",
  "Nehase",
] as const;

const monthAliases = new Map<string, (typeof monthOrder)[number]>([
  ["meskerem", "Meskerem"],
  ["tikimt", "Tikimt"],
  ["hidar", "Hidar"],
  ["tahisas", "Tahisas"],
  ["tir", "Tir"],
  ["yekatit", "Yekatit"],
  ["megabit", "Megabit"],
  ["miyaziya", "Miyaziya"],
  ["ginbot", "Ginbot"],
  ["sene", "Sene"],
  ["hamle", "Hamle"],
  ["hamlie", "Hamle"],
  ["hamliee", "Hamle"],
  ["hamilie", "Hamle"],
  ["nehase", "Nehase"],
  ["nehasie", "Nehase"],
  ["nehasi", "Nehase"],
]);

const zeroAmountReviewClassification = "Zero Amount – Review Required" as const;

export type LegacyDailyReceivedPaymentsImportOptions = {
  knownStudents?: ReadonlyArray<LegacyDailyReceivedPaymentsImportKnownStudent>;
  seedHistory?: LegacyDailyReceivedPaymentsImportHistorySnapshot | null;
};

type DailyImportHistory = {
  batchKeys: Set<string>;
  compositeKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
  fingerprintKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
  merchantReferenceKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
  transactionReferenceKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
  fullLineFingerprintKeys: Map<string, LegacyDailyReceivedPaymentsImportSignature>;
};

type LegacyDailyReceivedPaymentsImportStageTimings = {
  csvParse: number;
  duplicateDetection: number;
  fileRead: number;
  normalization: number;
  studentMatching: number;
  total: number;
  validation: number;
};

const globalDailyHistory = globalThis as typeof globalThis & {
  __amcDailyImportHistory?: DailyImportHistory;
};

const dailyImportHistory: DailyImportHistory = (globalDailyHistory.__amcDailyImportHistory ??= {
  batchKeys: new Set<string>(),
  compositeKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
  fingerprintKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
  merchantReferenceKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
  transactionReferenceKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
  fullLineFingerprintKeys: new Map<string, LegacyDailyReceivedPaymentsImportSignature>(),
});

function normalizeHeaderKey(value: string) {
  return value.trim().toLowerCase();
}

function cellToText(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  return String(value);
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeReferenceKey(value: string) {
  return normalizeText(value).toUpperCase();
}

function normalizeStudentId(value: string) {
  return normalizeText(value).replace(/\s*\/\s*/g, "/").replace(/\s+/g, "").toUpperCase();
}

function normalizeStudentName(value: string) {
  return normalizeText(value).toLowerCase();
}

function normalizeBillsKey(billsPeriod: string, academicYear: string) {
  return [normalizeText(billsPeriod), normalizeText(academicYear)].join("|");
}

function normalizePaidOnKey(value: string) {
  return normalizeText(value);
}

function normalizePaymentStatus(value: string) {
  const normalized = normalizeText(value);

  if (!normalized) {
    return "";
  }

  if (normalized.toLowerCase() === "recieved") {
    return "Received";
  }

  return normalized
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalizePhone(value: string) {
  return normalizeText(value);
}

function parseAmount(value: string) {
  const cleaned = normalizeText(value).replace(/[^\d.-]/g, "");

  if (!cleaned) {
    return null;
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatAmountText(value: number | null) {
  if (value === null) {
    return "";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function normalizeHistoricalGrade(value: string) {
  return normalizeText(value);
}

function normalizePaidDate(value: string) {
  const normalized = normalizeText(value);

  return normalized === "-" ? "" : normalized;
}

function createLegacyDailyReceivedPaymentsImportStageTimings(): LegacyDailyReceivedPaymentsImportStageTimings {
  return {
    csvParse: 0,
    duplicateDetection: 0,
    fileRead: 0,
    normalization: 0,
    studentMatching: 0,
    total: 0,
    validation: 0,
  };
}

function logLegacyDailyReceivedPaymentsImportStageTimings(fileName: string, timings: LegacyDailyReceivedPaymentsImportStageTimings) {
  const format = (label: string, value: number) => console.info(`[Daily Import Timing] ${fileName} - ${label}: ${value.toFixed(1)}ms`);

  format("File read", timings.fileRead);
  format("CSV parse", timings.csvParse);
  format("Normalization", timings.normalization);
  format("Student matching", timings.studentMatching);
  format("Duplicate detection", timings.duplicateDetection);
  format("Validation", timings.validation);
  format("Total", timings.total);
}

function parseBills(rawBills: string) {
  const trimmed = normalizeText(rawBills);

  if (!trimmed || trimmed === "-") {
    return {
      academicYear: "",
      isMissing: true,
      period: "",
      rawPeriod: "",
      rawYear: "",
      warningCode: null as LegacyDailyReceivedPaymentsImportWarningCode | null,
    };
  }

  const parts = trimmed.includes(",")
    ? trimmed.split(",")
    : trimmed.includes("/")
      ? trimmed.split("/")
      : trimmed.split(/\s+/);

  const rawPeriod = normalizeText(parts[0] ?? "");
  const rawYear = normalizeText(parts.slice(1).join(" "));
  const normalizedPeriod = monthAliases.get(rawPeriod.toLowerCase()) ?? rawPeriod;
  const academicYearMatch = rawYear.match(/\d{4}/) ?? trimmed.match(/\d{4}/);
  const academicYear = academicYearMatch?.[0] ?? rawYear.replace(/[^\d]/g, "");
  const warningCode =
    rawPeriod && normalizedPeriod !== rawPeriod ? ("legacy-month-spelling" as const) : null;

  return {
    academicYear,
    isMissing: false,
    period: normalizedPeriod,
    rawPeriod,
    rawYear,
    warningCode,
  };
}

function buildHeaderMapping(headerRow: string[]) {
  const mapping: ImportHeaderMapping = {};

  headerRow.forEach((value) => {
    const sourceKey = knownHeaderAliases[normalizeHeaderKey(value)];

    if (sourceKey) {
      mapping[sourceKey] = destinationFieldLabels[sourceKey];
    }
  });

  return expectedColumns.every((column) => Boolean(mapping[column])) ? mapping : null;
}

function buildHeaderIndexMap(headerRow: string[]) {
  const indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>> = {};

  headerRow.forEach((value, index) => {
    const sourceKey = knownHeaderAliases[normalizeHeaderKey(value)];

    if (sourceKey) {
      indexByColumn[sourceKey] = index;
    }
  });

  return indexByColumn;
}

function findHeaderRow(rows: string[][]) {
  for (let index = 0; index < rows.length; index += 1) {
    const row = (rows[index] ?? []).map(cellToText);
    const headerMapping = buildHeaderMapping(row);

    if (headerMapping) {
      return {
        headerIndex: index,
        headerMapping,
        headerRow: row,
        indexByColumn: buildHeaderIndexMap(row),
      };
    }
  }

  return null;
}

function buildRawValues(row: string[], indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>) {
  const rawValues: LegacyDailyReceivedPaymentsImportRawValues = {
    Bills: "",
    grade: "",
    merchantReference: "",
    name: "",
    paidOn: "",
    paymentStatus: "",
    phone: "",
    reference: "",
    registeredOn: "",
    studentId: "",
    totalAmount: "",
  };

  for (const column of expectedColumns) {
    const columnIndex = indexByColumn[column];
    rawValues[column] = columnIndex === undefined ? "" : cellToText(row[columnIndex]);
  }

  return rawValues;
}

function normalizeKnownStudents(knownStudents?: ReadonlyArray<LegacyDailyReceivedPaymentsImportKnownStudent>) {
  return (knownStudents ?? []).map((student) => ({
    fullName: normalizeText(student.fullName),
    sourceKind: student.sourceKind,
    studentId: normalizeStudentId(student.studentId),
  }));
}

export function seedLegacyDailyReceivedPaymentsImportHistory(
  snapshot: LegacyDailyReceivedPaymentsImportHistorySnapshot | null | undefined,
) {
  for (const batchKey of snapshot?.batchKeys ?? []) {
    dailyImportHistory.batchKeys.add(batchKey);
  }

  for (const [key, signature] of snapshot?.compositeKeys ?? []) {
    dailyImportHistory.compositeKeys.set(key, signature);
  }

  for (const [key, signature] of snapshot?.fingerprintKeys ?? []) {
    dailyImportHistory.fingerprintKeys.set(key, signature);
  }

  for (const [key, signature] of snapshot?.merchantReferenceKeys ?? []) {
    dailyImportHistory.merchantReferenceKeys.set(key, signature);
  }

  for (const [key, signature] of snapshot?.transactionReferenceKeys ?? []) {
    dailyImportHistory.transactionReferenceKeys.set(key, signature);
  }

  for (const [key, signature] of snapshot?.fullLineFingerprintKeys ?? []) {
    dailyImportHistory.fullLineFingerprintKeys.set(key, signature);
  }
}

function createHistoryKey(checksum: string, signature: LegacyDailyReceivedPaymentsImportSignature) {
  const referenceKey = signature.reference || signature.merchantReference || signature.compositeDuplicateKey || signature.fullLineFingerprint;
  return [checksum, referenceKey].join("|");
}

function createFingerprintKey(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
    signature.reference,
    signature.merchantReference,
    signature.paymentStatus.toLowerCase(),
    signature.historicalGrade.toLowerCase(),
  ].join("|");
}

function sameSignature(left: LegacyDailyReceivedPaymentsImportSignature, right: LegacyDailyReceivedPaymentsImportSignature) {
  return (
    left.studentId === right.studentId &&
    left.studentName === right.studentName &&
    left.amountText === right.amountText &&
    left.normalizedBills === right.normalizedBills &&
    left.billsPeriod === right.billsPeriod &&
    left.academicYear === right.academicYear &&
    left.paidOnCanonical === right.paidOnCanonical &&
    left.paidOn === right.paidOn &&
    left.paymentStatus === right.paymentStatus &&
    left.historicalGrade === right.historicalGrade &&
    left.reference === right.reference &&
    left.merchantReference === right.merchantReference &&
    left.compositeDuplicateKey === right.compositeDuplicateKey &&
    left.fullLineFingerprint === right.fullLineFingerprint
  );
}

function createCompositeDuplicateKey(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
  ].join("|");
}

function createFullLineFingerprint(signature: LegacyDailyReceivedPaymentsImportSignature) {
  return [
    signature.studentId,
    signature.studentName,
    signature.normalizedBills,
    signature.paidOnCanonical,
    signature.amountText,
    signature.reference,
    signature.merchantReference,
    signature.paymentStatus.toLowerCase(),
    signature.historicalGrade.toLowerCase(),
  ].join("|");
}

function buildStudentMatchResult(
  normalizedStudentId: string,
  rawName: string,
  knownStudents: ReadonlyArray<LegacyDailyReceivedPaymentsImportKnownStudent>,
): "Matched Student" | "Unmatched Student" | "Ambiguous Student Match" | "Student Identity Conflict" {
  if (!normalizedStudentId) {
    return "Unmatched Student";
  }

  const matches = knownStudents.filter((student) => normalizeStudentId(student.studentId) === normalizedStudentId);

  if (!matches.length) {
    return "Unmatched Student";
  }

  const preferredMatches = matches.filter((student) => student.sourceKind === "Committed Student Master");
  const candidates = preferredMatches.length ? preferredMatches : matches;
  const normalizedRawName = normalizeText(rawName).toLowerCase();
  const candidateNames = new Set(candidates.map((student) => normalizeText(student.fullName).toLowerCase()));

  if (candidates.some((student) => normalizeText(student.fullName).toLowerCase() === normalizedRawName)) {
    return "Matched Student";
  }

  if (candidateNames.size > 1) {
    return "Ambiguous Student Match";
  }

  return candidates.length > 1 ? "Ambiguous Student Match" : "Student Identity Conflict";
}

function createRow(
  row: string[],
  sourceRowNumber: number,
  indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>,
  knownStudents: ReadonlyArray<LegacyDailyReceivedPaymentsImportKnownStudent>,
  fileChecksum: string,
  fileTransactionHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileMerchantHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileCompositeHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileFingerprintHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  timings: LegacyDailyReceivedPaymentsImportStageTimings,
) {
  const normalizationStart = performance.now();
  const rawValues = buildRawValues(row, indexByColumn);
  const normalizedStudentId = normalizeStudentId(rawValues.studentId);
  const normalizedStudentName = normalizeStudentName(rawValues.name);
  const normalizedAmount = parseAmount(rawValues.totalAmount);
  const normalizedAmountText = formatAmountText(normalizedAmount);
  const normalizedPaymentStatus = normalizePaymentStatus(rawValues.paymentStatus);
  const normalizedHistoricalGrade = normalizeHistoricalGrade(rawValues.grade);
  const normalizedPhone = normalizePhone(rawValues.phone);
  const normalizedPaidOn = normalizePaidDate(rawValues.paidOn);
  const bills = parseBills(rawValues.Bills);
  const normalizedReference = normalizeText(rawValues.reference);
  const normalizedMerchantReference = normalizeText(rawValues.merchantReference);
  const normalizedRegisteredOn = normalizePaidDate(rawValues.registeredOn);
  const isZeroAmount = normalizedAmount === 0;
  const hasMissingReferences = !normalizedReference && !normalizedMerchantReference;
  timings.normalization += performance.now() - normalizationStart;

  const studentMatchingStart = performance.now();
  const studentMatchResult = buildStudentMatchResult(normalizedStudentId, rawValues.name, knownStudents);
  timings.studentMatching += performance.now() - studentMatchingStart;

  const warningCodes: LegacyDailyReceivedPaymentsImportWarningCode[] = [];
  const notes: string[] = [];
  let validationResult: LegacyDailyReceivedPaymentsImportRow["validationResult"] = "Valid";
  let classification: LegacyDailyReceivedPaymentsImportStatus = "New Transaction";

  if (!normalizeText(rawValues.name)) {
    validationResult = "Error";
    notes.push("Student name is missing.");
  }

  if (!normalizedStudentId) {
    validationResult = "Error";
    notes.push("Student ID is missing.");
  } else if (normalizedStudentId !== normalizeText(rawValues.studentId).toUpperCase()) {
    warningCodes.push("student-id-normalized");
    notes.push(`Student ID normalized to ${normalizedStudentId}.`);
  }

  if (normalizedAmount === null) {
    validationResult = "Error";
    notes.push("Amount could not be parsed.");
  }

  if (!normalizedPaidOn) {
    validationResult = "Error";
    notes.push("Payment date is missing.");
  }

  if (rawValues.paymentStatus.trim().toLowerCase() === "recieved") {
    warningCodes.push("recieved-status");
    notes.push("Raw payment status 'Recieved' normalized to 'Received'.");
  }

  if (!normalizedRegisteredOn || rawValues.registeredOn.trim() === "-") {
    warningCodes.push("registered-on-missing");
    notes.push("Registered date is preserved as missing.");
  }

  if (rawValues.phone.trim() === "9") {
    warningCodes.push("phone-only-nine");
    notes.push("Phone value contains only 9.");
  } else if (rawValues.phone.trim() === "999") {
    warningCodes.push("phone-999");
    notes.push("Phone value contains 999.");
  } else if (!rawValues.phone.trim()) {
    warningCodes.push("phone-empty");
    notes.push("Phone value is empty.");
  }

  if (bills.isMissing) {
    warningCodes.push("missing-bills");
    notes.push("Bills value is missing and must be reviewed.");
  } else if (bills.warningCode) {
    warningCodes.push(bills.warningCode);
    notes.push(`Bills month normalized to ${bills.period}.`);
  }

  if (hasMissingReferences) {
    warningCodes.push("missing-references");
    notes.push("Transaction reference and merchant reference are both missing.");
  }

  if (isZeroAmount) {
    warningCodes.push("zero-amount-review");
    notes.push("Zero amount transaction requires Finance review before posting.");
  }

  if (normalizedHistoricalGrade) {
    const normalizedGrade = normalizeText(rawValues.grade);
    if (normalizedHistoricalGrade !== normalizedGrade) {
      warningCodes.push("historical-grade-context");
      notes.push("Historical grade text was normalized for comparison only.");
    }
  }

  const duplicateDetectionStart = performance.now();
  const signature: LegacyDailyReceivedPaymentsImportSignature = {
    academicYear: bills.academicYear,
    amountText: normalizedAmountText,
    billsPeriod: bills.period,
    compositeDuplicateKey: "",
    fullLineFingerprint: "",
    historicalGrade: normalizedHistoricalGrade,
    merchantReference: normalizeReferenceKey(normalizedMerchantReference),
    normalizedBills: normalizeBillsKey(bills.period, bills.academicYear),
    paidOn: normalizedPaidOn,
    paidOnCanonical: normalizePaidOnKey(normalizedPaidOn),
    paymentStatus: normalizedPaymentStatus,
    reference: normalizeReferenceKey(normalizedReference),
    studentId: normalizedStudentId,
    studentName: normalizedStudentName,
  };
  signature.compositeDuplicateKey = createCompositeDuplicateKey(signature);
  signature.fullLineFingerprint = createFullLineFingerprint(signature);

  const transactionKey = signature.reference;
  const merchantKey = signature.merchantReference;
  const compositeKey = signature.compositeDuplicateKey;
  const fingerprintKey = signature.fullLineFingerprint;
  const historyKey = createHistoryKey(fileChecksum, signature);
  const previousTransaction = transactionKey ? fileTransactionHistory.get(transactionKey) : null;
  const previousMerchant = merchantKey ? fileMerchantHistory.get(merchantKey) : null;
  const previousComposite = fileCompositeHistory.get(compositeKey) ?? null;
  const previousFingerprint = fileFingerprintHistory.get(fingerprintKey) ?? null;
  const alreadyImportedTransaction = transactionKey ? dailyImportHistory.transactionReferenceKeys.get(transactionKey) : null;
  const alreadyImportedMerchant = merchantKey ? dailyImportHistory.merchantReferenceKeys.get(merchantKey) : null;
  const alreadyImportedComposite = dailyImportHistory.compositeKeys.get(compositeKey) ?? null;
  const alreadyImportedFingerprint = dailyImportHistory.fullLineFingerprintKeys.get(fingerprintKey) ?? null;
  const exactImportedMatch = alreadyImportedTransaction ?? alreadyImportedMerchant;
  const compositeImportedMatch = alreadyImportedComposite;
  const fingerprintImportedMatch = alreadyImportedFingerprint;
  const hasReferenceMatch = Boolean(transactionKey || merchantKey);
  const exactImportedConflict = exactImportedMatch && !sameSignature(exactImportedMatch, signature);
  const compositeImportedConflict = compositeImportedMatch && !sameSignature(compositeImportedMatch, signature);
  const fingerprintImportedConflict = fingerprintImportedMatch && !sameSignature(fingerprintImportedMatch, signature);

  if (previousTransaction && !sameSignature(previousTransaction, signature)) {
    classification = "Reference Conflict";
    notes.push("Transaction reference conflicts with another row in the same workbook.");
  } else if (previousMerchant && !sameSignature(previousMerchant, signature)) {
    classification = "Reference Conflict";
    notes.push("Merchant reference conflicts with another row in the same workbook.");
  } else if (previousComposite && !sameSignature(previousComposite, signature)) {
    classification = "Reference Conflict";
    notes.push("Composite duplicate details conflict with another row in the same workbook.");
  } else if (previousFingerprint && !sameSignature(previousFingerprint, signature)) {
    classification = "Reference Conflict";
    notes.push("Full fingerprint conflicts with another row in the same workbook.");
  } else if (exactImportedConflict) {
    classification = "Reference Conflict";
    notes.push("Exact reference match conflicts with a previously imported record.");
  } else if (compositeImportedConflict) {
    classification = hasReferenceMatch ? "Potential Duplicate" : "Reference Conflict";
    notes.push("Composite match conflicts with a previously imported record.");
  } else if (fingerprintImportedConflict) {
    classification = hasReferenceMatch ? "Potential Duplicate" : "Reference Conflict";
    notes.push("Full-line fingerprint conflicts with a previously imported record.");
  } else if (exactImportedMatch && sameSignature(exactImportedMatch, signature)) {
    classification = "Already Imported - Exact Reference Match";
    notes.push("This transaction reference already exists in the import history.");
  } else if (!hasReferenceMatch && compositeImportedMatch && sameSignature(compositeImportedMatch, signature)) {
    classification = "Already Imported - Composite Match";
    notes.push("This composite duplicate already exists in the import history.");
  } else if (!hasReferenceMatch && (compositeImportedMatch || fingerprintImportedMatch)) {
    classification = "Potential Duplicate";
    notes.push("This row matches a previously imported payment pattern and requires review.");
  } else if (hasReferenceMatch && (compositeImportedMatch || fingerprintImportedMatch)) {
    classification = "Potential Duplicate";
    notes.push("This row matches a previously imported payment pattern and requires review.");
  } else if (isZeroAmount) {
    classification = zeroAmountReviewClassification;
    notes.push("Zero amount rows require manual Finance review before posting.");
  } else if (hasMissingReferences) {
    classification = "Review Required";
    notes.push("Missing references require manual Finance review before posting.");
  } else if (previousTransaction || previousMerchant || previousComposite || previousFingerprint) {
    classification = "Potential Duplicate";
    notes.push("This row matches another transaction pattern in the current workbook.");
  } else if (studentMatchResult === "Ambiguous Student Match") {
    classification = "Error";
    notes.push("The student ID matched multiple possible student records and requires review.");
  } else if (studentMatchResult === "Student Identity Conflict") {
    classification = "Error";
    notes.push("The student ID matched a student record, but the source name did not match.");
  } else if (studentMatchResult === "Unmatched Student") {
    classification = "Unmatched Student";
    notes.push("The student ID was not matched to the known student directory.");
  } else {
    classification = "New Transaction";
  }
  timings.duplicateDetection += performance.now() - duplicateDetectionStart;

  const validationStart = performance.now();
  if (validationResult === "Valid" && warningCodes.length > 0) {
    validationResult = "Warning";
  }

  if (classification === "Reference Conflict") {
    validationResult = "Error";
  }

  if (validationResult === "Error") {
    classification = "Error";
  }

  const duplicateKey = transactionKey || merchantKey || compositeKey || fingerprintKey;

  const rowResult: LegacyDailyReceivedPaymentsImportRow = {
    classification,
    duplicateKey,
    notes,
    raw: rawValues,
    normalized: {
      academicYear: bills.academicYear,
      amount: normalizedAmount,
      billsPeriod: bills.period,
      historicalGrade: normalizedHistoricalGrade,
      merchantReference: normalizedMerchantReference,
      name: normalizeText(rawValues.name),
      paidOn: normalizedPaidOn,
      paymentStatus: normalizedPaymentStatus,
      phone: normalizedPhone,
      reference: normalizedReference,
      registeredOn: normalizedRegisteredOn,
      studentId: normalizedStudentId,
      paymentPeriod: bills.period,
    },
    sourceRowNumber,
    studentMatched: studentMatchResult === "Matched Student",
    studentMatchResult,
    validationResult,
    warningCodes,
  };
  timings.validation += performance.now() - validationStart;

  return {
    rowResult,
    signature,
    compositeKey,
    fingerprintKey,
    historyKey,
    merchantKey,
    transactionKey,
  };
}

function summarizeRows(rows: LegacyDailyReceivedPaymentsImportRow[]): LegacyDailyReceivedPaymentsImportSummary {
  const sourceRows = rows.length;
  const processedRows = rows.length;
  const errorRows = rows.filter((row) => row.validationResult === "Error").length;
  const warningRows = rows.filter((row) => row.validationResult === "Warning").length;
  const alreadyImportedRows = rows.filter((row) => row.classification.startsWith("Already Imported")).length;
  const potentialDuplicateRows = rows.filter((row) => row.classification === "Potential Duplicate").length;
  const referenceConflictRows = rows.filter((row) => row.classification === "Reference Conflict").length;
  const unmatchedStudentRows = rows.filter((row) => row.classification === "Unmatched Student").length;
  const reviewRequiredRows = rows.filter((row) => ["Review Required", zeroAmountReviewClassification].includes(row.classification)).length;
  const newRows = rows.filter((row) => row.classification === "New Transaction").length;
  const matchedStudentRows = rows.filter((row) => row.studentMatchResult === "Matched Student").length;
  const totalAmount = rows.reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const newTotal = rows
    .filter((row) => row.classification === "New Transaction")
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const alreadyImportedTotal = rows
    .filter((row) => row.classification.startsWith("Already Imported"))
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const reviewRequiredTotal = rows
    .filter((row) => ["Potential Duplicate", "Unmatched Student", "Reference Conflict", "Review Required", zeroAmountReviewClassification].includes(row.classification))
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const importableTotal = totalAmount - rows
    .filter((row) => row.validationResult === "Error")
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const importableRows = sourceRows - errorRows;
  const difference = totalAmount - (newTotal + alreadyImportedTotal + reviewRequiredTotal + rows
    .filter((row) => row.validationResult === "Error")
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0));

  const uniqueStudentIds = new Set(rows.map((row) => row.normalized.studentId)).size;
  const uniqueTransactionReferences = new Set(
    rows.map((row) => row.normalized.reference).filter(Boolean),
  ).size;
  const uniqueMerchantReferences = new Set(
    rows.map((row) => row.normalized.merchantReference).filter(Boolean),
  ).size;
  const missingBillsRows = rows.filter((row) => row.warningCodes.includes("missing-bills")).length;
  const missingReferenceRows = rows.filter((row) => row.warningCodes.includes("missing-references")).length;
  const zeroAmountRows = rows.filter((row) => row.warningCodes.includes("zero-amount-review")).length;
  const rawRegisteredOnMissingRows = rows.filter((row) => row.warningCodes.includes("registered-on-missing")).length;

  const paymentDateValues = rows
    .map((row) => row.normalized.paidOn)
    .filter((value) => Boolean(value) && !Number.isNaN(Date.parse(value)));

  const paymentDateRangeStart = paymentDateValues.length
    ? [...paymentDateValues].sort()[0] ?? ""
    : "";
  const paymentDateRangeEnd = paymentDateValues.length
    ? [...paymentDateValues].sort()[paymentDateValues.length - 1] ?? ""
    : "";

  const paymentPeriodMap = new Map<string, { academicYear: string; count: number; period: string }>();

  for (const row of rows) {
    const key = `${row.normalized.paymentPeriod}|${row.normalized.academicYear}`;
    const existing = paymentPeriodMap.get(key);

    if (existing) {
      existing.count += 1;
    } else if (row.normalized.paymentPeriod) {
      paymentPeriodMap.set(key, {
        academicYear: row.normalized.academicYear,
        count: 1,
        period: row.normalized.paymentPeriod,
      });
    }
  }

  const paymentPeriodCounts = Array.from(paymentPeriodMap.values()).sort((left, right) => {
    const leftIndex = monthOrder.indexOf(left.period as (typeof monthOrder)[number]);
    const rightIndex = monthOrder.indexOf(right.period as (typeof monthOrder)[number]);

    if (left.academicYear !== right.academicYear) {
      return left.academicYear.localeCompare(right.academicYear);
    }

    return (leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex) - (rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex);
  });

  return {
    alreadyImportedRows,
    alreadyImportedTotal,
    difference,
    errorRows,
    importableRows,
    importableTotal,
    matchedStudentRows,
    missingBillsRows,
    missingReferenceRows,
    newRows,
    newTotal,
    potentialDuplicateRows,
    processedRows,
    rawRegisteredOnMissingRows,
    referenceConflictRows,
    reviewRequiredRows,
    reviewRequiredTotal,
    sourceRows,
    sourceTotal: totalAmount,
    totalAmount,
    paymentDateRangeStart,
    paymentDateRangeEnd,
    paymentPeriodCounts,
    uniqueMerchantReferences,
    uniqueStudentIds,
    uniqueTransactionReferences,
    unmatchedStudentRows,
    warningRows,
    zeroAmountRows,
  };
}

async function calculateChecksum(file: File) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readWorkbook(file: File, detectedFormat: ImportSourceFileKind) {
  if (detectedFormat === "csv") {
    return readCsvWorkbook(file);
  }

  return XLSX.read(await file.arrayBuffer(), { cellDates: false, type: "array" });
}

function parseRowsFromSheet(
  sheet: XLSX.WorkSheet,
  knownStudents: ReadonlyArray<LegacyDailyReceivedPaymentsImportKnownStudent>,
  fileChecksum: string,
  fileTransactionHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileMerchantHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileCompositeHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  fileFingerprintHistory: Map<string, LegacyDailyReceivedPaymentsImportSignature>,
  timings: LegacyDailyReceivedPaymentsImportStageTimings,
) {
  const matrix = XLSX.utils.sheet_to_json(sheet, {
    blankrows: true,
    defval: "",
    header: 1,
    raw: false,
  }) as string[][];
  const headerInfo = findHeaderRow(matrix);

  if (!headerInfo) {
    return {
      headerMapping: null as ImportHeaderMapping | null,
      rows: [] as LegacyDailyReceivedPaymentsImportRow[],
    };
  }

  const { headerIndex, headerMapping, indexByColumn } = headerInfo;
  const rows: LegacyDailyReceivedPaymentsImportRow[] = [];

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = (matrix[index] ?? []).map(cellToText);

    const created = createRow(
      row,
      index + 1,
      indexByColumn,
      knownStudents,
      fileChecksum,
      fileTransactionHistory,
      fileMerchantHistory,
      fileCompositeHistory,
      fileFingerprintHistory,
      timings,
    );

    rows.push(created.rowResult);

    if (created.transactionKey) {
      fileTransactionHistory.set(created.transactionKey, created.signature);
    }

    if (created.merchantKey) {
      fileMerchantHistory.set(created.merchantKey, created.signature);
    }

    fileCompositeHistory.set(created.compositeKey, created.signature);
    fileFingerprintHistory.set(created.fingerprintKey, created.signature);
  }

  return {
    headerMapping,
    rows,
  };
}

function updateHistoryWithRows(rows: LegacyDailyReceivedPaymentsImportRow[], checksum: string) {
  for (const row of rows) {
    const signature: LegacyDailyReceivedPaymentsImportSignature = {
      academicYear: row.normalized.academicYear,
      amountText: row.normalized.amount === null ? "" : formatAmountText(row.normalized.amount),
      billsPeriod: row.normalized.billsPeriod,
      compositeDuplicateKey: "",
      fullLineFingerprint: "",
      normalizedBills: normalizeBillsKey(row.normalized.billsPeriod, row.normalized.academicYear),
      historicalGrade: row.normalized.historicalGrade,
      merchantReference: row.normalized.merchantReference,
      paidOn: row.normalized.paidOn,
      paidOnCanonical: normalizePaidOnKey(row.normalized.paidOn),
      paymentStatus: row.normalized.paymentStatus,
      reference: row.normalized.reference,
      studentId: row.normalized.studentId,
      studentName: normalizeStudentName(row.normalized.name),
    };
    signature.compositeDuplicateKey = createCompositeDuplicateKey(signature);
    signature.fullLineFingerprint = createFullLineFingerprint(signature);

    const batchKey = createHistoryKey(checksum, signature);

    dailyImportHistory.batchKeys.add(batchKey);
    dailyImportHistory.compositeKeys.set(signature.compositeDuplicateKey, signature);
    dailyImportHistory.fingerprintKeys.set(createFingerprintKey(signature), signature);

    if (signature.reference) {
      dailyImportHistory.transactionReferenceKeys.set(signature.reference, signature);
    }

    if (signature.merchantReference) {
      dailyImportHistory.merchantReferenceKeys.set(signature.merchantReference, signature);
    }

    dailyImportHistory.fullLineFingerprintKeys.set(signature.fullLineFingerprint, signature);
  }
}

export async function parseLegacyDailyReceivedPaymentsImport(
  file: File,
  options: LegacyDailyReceivedPaymentsImportOptions = {},
): Promise<LegacyDailyReceivedPaymentsImportParseResult> {
  const timings = createLegacyDailyReceivedPaymentsImportStageTimings();
  const totalStart = performance.now();

  if (options.seedHistory) {
    seedLegacyDailyReceivedPaymentsImportHistory(options.seedHistory);
  }

  const fileReadStart = performance.now();
  const detectedFormat = await detectWorkbookFormat(file);
  const checksum = await calculateChecksum(file);
  timings.fileRead += performance.now() - fileReadStart;

  const csvParseStart = performance.now();
  const workbook = await readWorkbook(file, detectedFormat);
  timings.csvParse += performance.now() - csvParseStart;
  const worksheetNames = workbook.SheetNames;
  const rows: LegacyDailyReceivedPaymentsImportRow[] = [];
  const warnings: string[] = [];
  let headerMapping: ImportHeaderMapping | null = null;
  let profileMatched = false;
  const knownStudents = normalizeKnownStudents(options.knownStudents);
  const fileTransactionHistory = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const fileMerchantHistory = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const fileCompositeHistory = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();
  const fileFingerprintHistory = new Map<string, LegacyDailyReceivedPaymentsImportSignature>();

  for (const sheetName of worksheetNames) {
    const sheet = workbook.Sheets[sheetName];

    if (!sheet) {
      continue;
    }

    const parsed = parseRowsFromSheet(
      sheet,
      knownStudents,
      checksum,
      fileTransactionHistory,
      fileMerchantHistory,
      fileCompositeHistory,
      fileFingerprintHistory,
      timings,
    );

    if (parsed.headerMapping) {
      profileMatched = true;
      headerMapping = parsed.headerMapping;
      rows.push(...parsed.rows);
    } else {
      warnings.push(`Worksheet "${sheetName}" did not match the ${legacyDailyReceivedPaymentsImportProfileName} profile.`);
    }
  }

  const summary = summarizeRows(rows);
  timings.total = performance.now() - totalStart;
  logLegacyDailyReceivedPaymentsImportStageTimings(file.name, timings);

  warnings.push(
    `${summary.sourceRows} source row(s) were read from the workbook.`,
    `${summary.processedRows} row(s) were processed.`,
    `${summary.uniqueStudentIds} unique normalized Student ID(s) were found.`,
    `${summary.uniqueTransactionReferences} unique transaction reference(s) were found.`,
    `${summary.uniqueMerchantReferences} unique merchant reference(s) were found.`,
    `${summary.totalAmount === summary.sourceTotal ? "Source total reconciled before matching." : "Source total differs from the computed total."}`,
  );

  if (summary.warningRows > 0) {
    warnings.push(`${summary.warningRows} row(s) contain warnings that should be reviewed.`);
  }

  if (summary.referenceConflictRows > 0) {
    warnings.push(`${summary.referenceConflictRows} row(s) contain reference conflicts.`);
  }

  if (summary.reviewRequiredRows > 0) {
    warnings.push(`${summary.reviewRequiredRows} row(s) require Finance review before posting.`);
  }

  if (summary.zeroAmountRows > 0) {
    warnings.push(`${summary.zeroAmountRows} zero-amount row(s) were preserved for review.`);
  }

  if (summary.unmatchedStudentRows > 0) {
    warnings.push(`${summary.unmatchedStudentRows} row(s) did not match the known student directory.`);
  }

  updateHistoryWithRows(rows, checksum);

  return {
    fileInfo: {
      checksum,
      detectedFormat,
      fileName: file.name,
      fileSize: file.size,
      importProfile: profileMatched ? legacyDailyReceivedPaymentsImportProfileName : "Unknown Import Format",
      uploadTimestamp: new Date(file.lastModified || Date.now()).toISOString(),
      worksheetNames,
      headerMapping,
    },
    headerMapping,
    rows,
    summary,
    warnings,
  };
}


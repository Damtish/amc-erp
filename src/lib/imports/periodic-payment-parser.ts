import * as XLSX from "xlsx";

import { readCsvWorkbook } from "@/lib/imports/csv-utils";
import { detectWorkbookFormat } from "@/lib/imports/detect-workbook-format";
import { periodicStudentPaymentImportProfileName as periodicPaymentImportProfileName } from "@/lib/imports/finance-import-profiles";
import type {
  ImportHeaderMapping,
  ImportSourceFileKind,
  PeriodicPaymentImportParseResult,
  PeriodicPaymentImportRow,
  PeriodicPaymentWarningCode,
} from "@/types/imports";

export { periodicPaymentImportProfileName };

const expectedColumns = [
  "#",
  "Student",
  "Grade",
  "Student Id",
  "Phone",
  "Payment Period",
  "Amount",
  "Student Category",
  "Status",
  "Date",
] as const;

const destinationFieldLabels: Record<(typeof expectedColumns)[number], string> = {
  "#": "Source Row Number",
  Student: "Student Full Name",
  Grade: "Legacy Program/Intake Value",
  "Student Id": "Student ID",
  Phone: "Raw Contact Value",
  "Payment Period": "Ethiopian Period",
  Amount: "Amount",
  "Student Category": "Fee Category",
  Status: "Source Status",
  Date: "Source Date",
};

const knownHeaderAliases: Record<string, (typeof expectedColumns)[number]> = {
  "#": "#",
  student: "Student",
  grade: "Grade",
  "student id": "Student Id",
  "student id.": "Student Id",
  "student id no": "Student Id",
  phone: "Phone",
  "payment period": "Payment Period",
  amount: "Amount",
  "student category": "Student Category",
  status: "Status",
  date: "Date",
};

const knownMonths = [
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

const knownMonthLookup = new Map(knownMonths.map((month) => [normalizeKey(month), month]));

const suspiciousPrefixes = new Set(["DRCN", "DRPH", "LML", "MD", "NRS", "PH", "PUBH", "DGR"]);

function normalizeKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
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

function normalizeStudentId(value: string) {
  return value.trim().replace(/\s*\/\s*/g, "/").toUpperCase();
}

function normalizePaymentPeriod(value: string) {
  const normalized = value.trim();
  return knownMonthLookup.get(normalizeKey(normalized)) ?? normalized;
}

function normalizeAmountText(value: string) {
  return value.trim().replace(/[^\d.-]/g, "");
}

function parseAmount(value: string) {
  const text = normalizeAmountText(value);

  if (!text) {
    return null;
  }

  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

function formatChecksum(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function calculateChecksum(file: File) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return formatChecksum(new Uint8Array(digest));
}

function isBlankRow(values: Record<string, string>) {
  return Object.values(values).every((value) => !value.trim());
}

function detectHeaderMapping(headerRow: string[]) {
  const mapping: ImportHeaderMapping = {};

  headerRow.forEach((value) => {
    const normalized = normalizeKey(value);
    const sourceKey = knownHeaderAliases[normalized];

    if (!sourceKey) {
      return;
    }

    mapping[sourceKey] = destinationFieldLabels[sourceKey];
  });

  return expectedColumns.every((column) => mapping[column]);
}

function buildHeaderIndexMap(headerRow: string[]) {
  const indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>> = {};

  headerRow.forEach((value, index) => {
    const sourceKey = knownHeaderAliases[normalizeKey(value)];

    if (sourceKey) {
      indexByColumn[sourceKey] = index;
    }
  });

  return indexByColumn;
}

function findHeaderRow(rows: string[][]) {
  for (let index = 0; index < rows.length; index += 1) {
    const row = (rows[index] ?? []).map(cellToText);

    if (detectHeaderMapping(row)) {
      return { headerIndex: index, headerRow: row, indexByColumn: buildHeaderIndexMap(row) };
    }
  }

  return null;
}

function buildRowValues(row: string[], indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>) {
  const sourceValues: Record<string, string> = {};

  for (const column of expectedColumns) {
    const columnIndex = indexByColumn[column];
    sourceValues[column] = columnIndex === undefined ? "" : cellToText(row[columnIndex]);
  }

  return sourceValues;
}

function buildExtraColumns(row: string[], headerRow: string[], indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>) {
  return headerRow
    .map((label, index) => {
      const recognized = Object.values(indexByColumn).some((columnIndex) => columnIndex === index);

      return recognized
        ? null
        : {
            label: label || `Extra Column ${index + 1}`,
            value: cellToText(row[index]),
          };
    })
    .filter((item): item is { label: string; value: string } => item !== null);
}

function createRow(
  row: string[],
  headerRow: string[],
  sheetName: string,
  sourceRowNumber: number,
  indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>,
  duplicateFingerprintSet: Set<string>,
  duplicateFingerprintSeen: Set<string>,
) {
  const rawValues = buildRowValues(row, indexByColumn);
  const extraColumns = buildExtraColumns(row, headerRow, indexByColumn);
  const normalizedStudentId = normalizeStudentId(rawValues["Student Id"]);
  const normalizedPaymentPeriod = normalizePaymentPeriod(rawValues["Payment Period"]);
  const normalizedAmountText = normalizeAmountText(rawValues.Amount);
  const normalizedAmount = parseAmount(rawValues.Amount);
  const sourceStatus = rawValues.Status.trim();
  const sourceDate = rawValues.Date.trim();
  const issues: Array<{ code: string; message: string; severity: "warning" | "error" }> = [];
  const notes: string[] = [];

  if (isBlankRow(rawValues) && !extraColumns.length) {
    issues.push({ code: "blank-row", message: "Blank row detected.", severity: "error" });
  } else {
    if (!rawValues["Student Id"].trim()) {
      issues.push({ code: "missing-student-id", message: "Missing student ID.", severity: "error" });
    }

    if (!rawValues.Student.trim()) {
      issues.push({ code: "missing-student-name", message: "Missing student name.", severity: "error" });
    }

    if (!rawValues.Amount.trim()) {
      issues.push({ code: "missing-amount", message: "Missing amount.", severity: "error" });
    } else if (normalizedAmount === null) {
      issues.push({ code: "invalid-amount", message: "Amount is not numeric.", severity: "error" });
    } else if (normalizedAmount < 0) {
      issues.push({ code: "negative-amount", message: "Amount cannot be negative.", severity: "error" });
    }

    if (!rawValues["Payment Period"].trim()) {
      issues.push({ code: "missing-payment-period", message: "Missing payment period.", severity: "error" });
    } else if (!knownMonthLookup.has(normalizeKey(normalizedPaymentPeriod))) {
      issues.push({
        code: "unknown-month",
        message: `Unknown Ethiopian month: ${rawValues["Payment Period"].trim()}.`,
        severity: "error",
      });
    }

    if (!sourceStatus) {
      issues.push({ code: "missing-status", message: "Missing status.", severity: "error" });
    }

    if (rawValues.Phone.trim() === "9") {
      issues.push({
        code: "phone-suspicious",
        message: "Phone value contains only 9 and should be reviewed.",
        severity: "warning",
      });
    }

    if (sourceDate === "--") {
      issues.push({
        code: "date-placeholder",
        message: "Date value is -- and should be reviewed.",
        severity: "warning",
      });
    } else if (sourceDate && Number.isNaN(Date.parse(sourceDate))) {
      issues.push({ code: "invalid-date", message: "Invalid date value.", severity: "error" });
    }

    if (normalizedStudentId !== rawValues["Student Id"].trim().toUpperCase()) {
      issues.push({
        code: "student-id-normalized",
        message: `Student ID normalized to ${normalizedStudentId}.`,
        severity: "warning",
      });
    }

    const studentPrefix = normalizedStudentId.split("/")[0] ?? "";
    if (studentPrefix && !suspiciousPrefixes.has(studentPrefix)) {
      issues.push({
        code: "student-id-prefix",
        message: `Student ID prefix ${studentPrefix} should be reviewed.`,
        severity: "warning",
      });
    }

    const gradeText = rawValues.Grade.trim();
    if (gradeText && /^[0-9]+$/.test(gradeText)) {
      issues.push({
        code: "legacy-grade-format",
        message: "Legacy Grade value does not clearly combine program and intake information.",
        severity: "warning",
      });
    }

    if (extraColumns.length) {
      issues.push({
        code: "extra-columns",
        message: "Unexpected extra columns were found on this worksheet.",
        severity: "warning",
      });
    }
  }

  const fingerprint = [normalizedStudentId, normalizedPaymentPeriod.toLowerCase(), normalizedAmountText].join("|");
  const duplicateInSourceFile = duplicateFingerprintSeen.has(fingerprint);
  const duplicateInPrototypeDataset = duplicateFingerprintSet.has(fingerprint);

  if (!duplicateInSourceFile) {
    duplicateFingerprintSeen.add(fingerprint);
  }

  if (duplicateInSourceFile || duplicateInPrototypeDataset) {
    issues.push({
      code: duplicateInPrototypeDataset ? "duplicate-prototype" : "duplicate-source",
      message: duplicateInPrototypeDataset
        ? "Duplicate record already exists in the current prototype dataset."
        : "Duplicate row found inside the uploaded file.",
      severity: "warning",
    });
  }

  const warningMessages = issues.filter((item) => item.severity === "warning").map((item) => item.message);
  const errorMessages = issues.filter((item) => item.severity === "error").map((item) => item.message);
  const warningCodes = issues
    .filter((item) => item.severity === "warning")
    .map((item) => item.code as PeriodicPaymentWarningCode);

  let validationResult: "Valid" | "Warning" | "Error" | "Duplicate" = "Valid";
  if (errorMessages.length) {
    validationResult = "Error";
  } else if (duplicateInSourceFile || duplicateInPrototypeDataset) {
    validationResult = "Duplicate";
  } else if (warningMessages.length) {
    validationResult = "Warning";
  }

  notes.push(...warningMessages, ...errorMessages);

  return {
    extraColumns,
    legacyGrade: rawValues.Grade,
    normalized: {
      amount: normalizedAmount,
      amountText: normalizedAmountText,
      date: sourceDate,
      paymentPeriod: normalizedPaymentPeriod,
      sourceStatus,
      studentId: normalizedStudentId,
      studentName: rawValues.Student.trim(),
    },
    notes,
    proposedDestinationFields: [
      { label: "Student Full Name", value: rawValues.Student.trim() || "-" },
      { label: "Student ID", value: normalizedStudentId || "-" },
      { label: "Ethiopian Period", value: normalizedPaymentPeriod || "-" },
      { label: "Amount", value: normalizedAmount === null ? "-" : String(normalizedAmount) },
      { label: "Fee Category", value: rawValues["Student Category"].trim() || "-" },
      { label: "Source Status", value: sourceStatus || "-" },
      { label: "Source Date", value: sourceDate || "-" },
    ],
    raw: {
      amount: rawValues.Amount,
      date: rawValues.Date,
      feeCategory: rawValues["Student Category"],
      grade: rawValues.Grade,
      phone: rawValues.Phone,
      paymentPeriod: rawValues["Payment Period"],
      sourceStatus,
      student: rawValues.Student,
      studentId: rawValues["Student Id"],
    },
    rawColumns: rawValues,
    sheetName,
    sourceRowNumber,
    warningCodes,
    validationMessages: notes,
    validationResult,
    duplicateInPrototypeDataset,
    duplicateInSourceFile,
  };
}

const prototypeExistingImportFingerprints = new Set<string>([
  "DRCN/045/24|hidar|1900",
  "DRPH/036/24|tikimt|2200",
]);

function parseRowsFromSheet(
  sheet: XLSX.WorkSheet,
  sheetName: string,
  duplicateFingerprintSeen: Set<string>,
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
      headerMapping: null,
      rows: [] as PeriodicPaymentImportRow[],
    };
  }

  const { headerIndex, headerRow, indexByColumn } = headerInfo;
  const rows: PeriodicPaymentImportRow[] = [];

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = (matrix[index] ?? []).map(cellToText);
    rows.push(
      createRow(
        row,
        headerRow,
        sheetName,
        index + 1,
        indexByColumn,
        prototypeExistingImportFingerprints,
        duplicateFingerprintSeen,
      ),
    );
  }

  return {
    headerMapping: Object.fromEntries(
      expectedColumns.map((column) => [column, destinationFieldLabels[column]]),
    ),
    rows,
  };
}

async function readWorkbook(file: File, detectedFormat: ImportSourceFileKind) {
  if (detectedFormat === "csv") {
    return readCsvWorkbook(file);
  }

  return XLSX.read(await file.arrayBuffer(), { cellDates: false, type: "array" });
}

export async function parsePeriodicPaymentImport(file: File): Promise<PeriodicPaymentImportParseResult> {
  const detectedFormat = await detectWorkbookFormat(file);
  const checksum = await calculateChecksum(file);
  const workbook = await readWorkbook(file, detectedFormat);
  const worksheetNames = workbook.SheetNames;
  const rows: PeriodicPaymentImportRow[] = [];
  const warnings: string[] = [];
  let headerMapping: ImportHeaderMapping | null = null;
  let profileMatched = false;
  const duplicateFingerprintSeen = new Set<string>();

  for (const sheetName of worksheetNames) {
    const sheet = workbook.Sheets[sheetName];

    if (!sheet) {
      continue;
    }

    const parsed = parseRowsFromSheet(sheet, sheetName, duplicateFingerprintSeen);

    if (parsed.headerMapping) {
      profileMatched = true;
      headerMapping = parsed.headerMapping;
      rows.push(...parsed.rows);
    } else {
      warnings.push(`Worksheet "${sheetName}" did not match the Periodic Student Payment import profile.`);
    }
  }

  const importProfile = profileMatched ? periodicPaymentImportProfileName : "Unknown Import Format";

  return {
    fileInfo: {
      checksum,
      detectedFormat,
      fileName: file.name,
      fileSize: file.size,
      importProfile,
      uploadTimestamp: new Date(file.lastModified || Date.now()).toISOString(),
      worksheetNames,
      headerMapping,
    },
    rows,
    warnings,
  };
}

export function getPeriodicPaymentImportTemplateHeaders() {
  return [...expectedColumns];
}

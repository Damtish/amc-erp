import * as XLSX from "xlsx";

import { readCsvWorkbook } from "@/lib/imports/csv-utils";
import { detectWorkbookFormat } from "@/lib/imports/detect-workbook-format";
import { legacyFinanceStudentMasterFeeSetupImportProfileName as studentMasterImportProfileName } from "@/lib/imports/finance-import-profiles";
import type {
  ImportHeaderMapping,
  ImportSourceFileKind,
} from "@/types/imports";
import type {
  StudentMasterDuplicateGroup,
  StudentMasterImportParseResult,
  StudentMasterImportRow,
  StudentMasterNameSplit,
  StudentMasterRawBranchClassification,
} from "@/types/student-master";

export { studentMasterImportProfileName };

const expectedColumns = ["Name", "Phone", "Student Id", "Grade", "Branch", "Student Category"] as const;

const destinationFieldLabels: Record<(typeof expectedColumns)[number], string> = {
  Name: "Raw Full Name",
  Phone: "Raw Phone",
  "Student Id": "Raw Student ID",
  Grade: "Raw Legacy Grade",
  Branch: "Raw Legacy Branch",
  "Student Category": "Raw Finance Fee Category",
};

const knownHeaderAliases: Record<string, (typeof expectedColumns)[number]> = {
  branch: "Branch",
  grade: "Grade",
  name: "Name",
  phone: "Phone",
  "student category": "Student Category",
  "student id": "Student Id",
};

const phoneWarningValues = new Set(["9", "999", "4825"]);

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

function normalizeStudentName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeLegacyStudentId(value: string) {
  return value.trim().replace(/\s+/g, "").replace(/\/+/g, "/").toUpperCase();
}

function normalizePhoneValue(value: string) {
  return value.trim().replace(/[^\d]/g, "");
}

function splitStudentName(fullName: string): StudentMasterNameSplit {
  const normalized = normalizeStudentName(fullName);
  const parts = normalized ? normalized.split(" ") : [];

  if (parts.length === 0) {
    return {
      firstName: "",
      middleName: "",
      lastName: "",
      partCount: 0,
      proposedDisplayName: "",
    };
  }

  if (parts.length === 1) {
    return {
      firstName: parts[0] ?? "",
      middleName: "",
      lastName: "",
      partCount: 1,
      proposedDisplayName: parts[0] ?? "",
    };
  }

  if (parts.length === 2) {
    return {
      firstName: parts[0] ?? "",
      middleName: "",
      lastName: parts[1] ?? "",
      partCount: 2,
      proposedDisplayName: normalized,
    };
  }

  const [firstName, ...rest] = parts;
  const lastName = rest.pop() ?? "";

  return {
    firstName: firstName ?? "",
    middleName: rest.join(" "),
    lastName,
    partCount: parts.length,
    proposedDisplayName: normalized,
  };
}

function parseLegacyGrade(value: string) {
  const normalized = normalizeStudentName(value);
  const match = normalized.match(/^(.*?)(\d{4})$/);

  if (!match) {
    return {
      intakeSection: normalized,
      program: normalized,
      parsed: false,
    };
  }

  return {
    intakeSection: match[2] ?? "",
    program: (match[1] ?? "").trim().replace(/\s+/g, " "),
    parsed: true,
  };
}

function classifyBranch(value: string): StudentMasterRawBranchClassification {
  const trimmed = value.trim();

  if (!trimmed || trimmed === "-") {
    return "Missing Branch";
  }

  if (trimmed === "4825") {
    return "Legacy Branch Requires Mapping";
  }

  return "Mapped Branch";
}

function buildHeaderMapping(headerRow: string[]) {
  const mapping: ImportHeaderMapping = {};

  headerRow.forEach((value) => {
    const sourceKey = knownHeaderAliases[normalizeKey(value)];

    if (sourceKey) {
      mapping[sourceKey] = destinationFieldLabels[sourceKey];
    }
  });

  return expectedColumns.every((column) => Boolean(mapping[column])) ? mapping : null;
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
  const rawValues: Record<(typeof expectedColumns)[number], string> = {
    Branch: "",
    Grade: "",
    Name: "",
    Phone: "",
    "Student Category": "",
    "Student Id": "",
  };

  for (const column of expectedColumns) {
    const columnIndex = indexByColumn[column];
    rawValues[column] = columnIndex === undefined ? "" : cellToText(row[columnIndex]);
  }

  return rawValues;
}

function buildTemplateWorkbook() {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([[...expectedColumns]]);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Student Master");
  return workbook;
}

function buildTemplateBlob() {
  const workbook = buildTemplateWorkbook();
  const arrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  return new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function buildStudentMasterRow(
  row: string[],
  headerRow: string[],
  sheetName: string,
  sourceRowNumber: number,
  indexByColumn: Partial<Record<(typeof expectedColumns)[number], number>>,
): StudentMasterImportRow {
  const rawValues = buildRawValues(row, indexByColumn);
  const nameSplit = splitStudentName(rawValues.Name);
  const legacyGrade = parseLegacyGrade(rawValues.Grade);
  const normalizedStudentId = normalizeLegacyStudentId(rawValues["Student Id"]);
  const normalizedBranch = rawValues.Branch.trim();
  const branchClassification = classifyBranch(rawValues.Branch);
  const phoneDigits = normalizePhoneValue(rawValues.Phone);
  const hasBranchColumn = headerRow.some((value) => normalizeKey(value) === "branch");
  const warnings: string[] = [];

  if (phoneWarningValues.has(phoneDigits)) {
    warnings.push("Phone value is preserved exactly and should be reviewed.");
  }

  if (branchClassification === "Legacy Branch Requires Mapping") {
    warnings.push("Branch value 4825 requires legacy branch mapping review.");
  }

  if (nameSplit.partCount > 3) {
    warnings.push("The student name contains more than three parts and should be reviewed for display splitting only.");
  }

  if (!legacyGrade.parsed) {
    warnings.push("The legacy Grade value could not be split into a program and intake/section value automatically.");
  }

  const validationMessages = [...warnings];

  return {
    duplicateInSourceFile: false,
    duplicateInPrototypeDataset: false,
    hasBranchColumn,
    matchResult: "New Student",
    nameSplit,
    notes: warnings,
    proposedDestinationFields: [
      { label: "Raw Full Name", value: rawValues.Name || "-" },
      { label: "Proposed Name Split", value: nameSplit.proposedDisplayName || "-" },
      { label: "Raw Student ID", value: rawValues["Student Id"] || "-" },
      { label: "Normalized Student ID", value: normalizedStudentId || "-" },
      { label: "Raw Phone", value: rawValues.Phone || "-" },
      { label: "Raw Legacy Grade", value: rawValues.Grade || "-" },
      { label: "Proposed Program", value: legacyGrade.program || "-" },
      { label: "Proposed Intake/Section", value: legacyGrade.intakeSection || "-" },
      { label: "Raw Branch", value: rawValues.Branch || "-" },
      { label: "Student Category", value: rawValues["Student Category"] || "-" },
    ],
    raw: {
      branch: rawValues.Branch,
      fullName: rawValues.Name,
      grade: rawValues.Grade,
      phone: rawValues.Phone,
      studentCategory: rawValues["Student Category"],
      studentId: rawValues["Student Id"],
    },
    normalized: {
      branch: normalizedBranch,
      fullName: normalizeStudentName(rawValues.Name),
      gradeIntakeSection: legacyGrade.intakeSection,
      gradeProgram: legacyGrade.program,
      studentId: normalizedStudentId,
    },
    rawBranchClassification: branchClassification,
    sheetName,
    sourceRowNumber,
    validationMessages,
    validationResult: warnings.length ? "Warning" : "Valid",
  };
}

function classifyDuplicateGroup(rows: StudentMasterImportRow[]) {
  const uniqueNames = new Set(rows.map((row) => row.normalized.fullName));
  const uniqueEnrollments = new Set(
    rows.map((row) => [
      row.normalized.gradeProgram,
      row.normalized.gradeIntakeSection,
      row.normalized.branch,
      row.raw.studentCategory.trim(),
    ].join("|")),
  );
  const uniqueRawRows = new Set(
    rows.map((row) => [
      row.raw.fullName.trim(),
      row.raw.phone.trim(),
      row.raw.studentId.trim(),
      row.raw.grade.trim(),
      row.raw.branch.trim(),
      row.raw.studentCategory.trim(),
    ].join("|")),
  );

  if (uniqueNames.size > 1) {
    return "Blocking Identity Conflict" as const;
  }

  if (uniqueEnrollments.size > 1) {
    return "Enrollment/Program Conflict" as const;
  }

  return uniqueRawRows.size === 1 ? "Duplicate Row" : "Already Exists";
}

function finalizeRows(rows: StudentMasterImportRow[]) {
  const rowsByStudentId = new Map<string, StudentMasterImportRow[]>();
  const rowsByFullName = new Map<string, StudentMasterImportRow[]>();

  for (const row of rows) {
    if (!rowsByStudentId.has(row.normalized.studentId)) {
      rowsByStudentId.set(row.normalized.studentId, []);
    }

    rowsByStudentId.get(row.normalized.studentId)?.push(row);

    if (!rowsByFullName.has(row.normalized.fullName)) {
      rowsByFullName.set(row.normalized.fullName, []);
    }

    rowsByFullName.get(row.normalized.fullName)?.push(row);
  }

  const duplicateGroups: StudentMasterDuplicateGroup[] = [];

  for (const [normalizedStudentId, groupRows] of rowsByStudentId.entries()) {
    if (groupRows.length <= 1) {
      continue;
    }

    const classification = classifyDuplicateGroup(groupRows);
    duplicateGroups.push({
      classification,
      normalizedStudentId,
      rowCount: groupRows.length,
      rowNumbers: groupRows.map((row) => row.sourceRowNumber).sort((left, right) => left - right),
    });

    if (classification === "Blocking Identity Conflict" || classification === "Enrollment/Program Conflict") {
      for (const row of groupRows) {
        row.matchResult = classification;
        row.validationResult = "Error";
        row.validationMessages.push(`${classification} detected for Student ID ${normalizedStudentId}.`);
      }
      continue;
    }

    groupRows.forEach((row, index) => {
      if (index === 0) {
        row.matchResult = "New Student";
        return;
      }

      row.matchResult = classification;
      row.validationResult = "Duplicate";
      row.duplicateInSourceFile = true;
      row.validationMessages.push(`${classification} detected for Student ID ${normalizedStudentId}.`);
    });
  }

  const nameDuplicateRows = new Set<number>();
  for (const groupRows of rowsByFullName.values()) {
    const uniqueIds = new Set(groupRows.map((row) => row.normalized.studentId));

    if (groupRows.length > 1 && uniqueIds.size > 1) {
      for (const row of groupRows) {
        if (row.validationResult === "Valid") {
          row.matchResult = "Potential Name Duplicate";
          row.validationResult = "Warning";
          row.validationMessages.push("The same full name appears across multiple Student IDs.");
          nameDuplicateRows.add(row.sourceRowNumber);
        }
      }
    }
  }

  return {
    duplicateGroups,
    nameDuplicateRows,
  };
}

function summarizeRows(rows: StudentMasterImportRow[], duplicateGroups: StudentMasterDuplicateGroup[]) {
  const sourceRows = rows.length;
  const processedRows = rows.length;
  const duplicateRows = rows.filter((row) => row.validationResult === "Duplicate").length;
  const errorRows = rows.filter((row) => row.validationResult === "Error").length;
  const warningRows = rows.filter((row) => row.validationResult === "Warning").length;
  const blankStudentIds = rows.filter((row) => !row.raw.studentId.trim()).length;
  const blankNames = rows.filter((row) => !row.raw.fullName.trim()).length;
  const phoneWarningRows = rows.filter((row) => row.notes.some((note) => note.includes("Phone value"))).length;
  const unusualNamePartCountRows = rows.filter((row) => row.nameSplit.partCount > 3).length;
  const mappedBranchRows = rows.filter((row) => row.rawBranchClassification === "Mapped Branch").length;
  const legacyBranchRequiresMappingRows = rows.filter((row) => row.rawBranchClassification === "Legacy Branch Requires Mapping").length;
  const missingBranchRows = rows.filter((row) => row.rawBranchClassification === "Missing Branch").length;
  const uniqueRawStudentIds = new Set(rows.map((row) => row.raw.studentId.trim())).size;
  const uniqueNormalizedStudentIds = new Set(rows.map((row) => row.normalized.studentId)).size;
  const identityConflicts = duplicateGroups.filter((group) => group.classification === "Blocking Identity Conflict").length;
  const enrollmentConflicts = duplicateGroups.filter((group) => group.classification === "Enrollment/Program Conflict").length;
  const potentialNameDuplicates = rows.filter((row) => row.matchResult === "Potential Name Duplicate").length;
  const newStudents = uniqueNormalizedStudentIds;
  const existingStudents = duplicateRows;
  const rowsNotImported = errorRows + duplicateRows;

  return {
    blankNames,
    blankStudentIds,
    blockingRows: errorRows + duplicateRows,
    duplicateGroups,
    duplicateNormalizedIdGroups: duplicateGroups.length,
    duplicateRows,
    enrollmentConflicts,
    errorRows,
    existingStudents,
    identityConflicts,
    legacyBranchRequiresMappingRows,
    mappedBranchRows,
    missingBranchRows,
    missingIds: blankStudentIds,
    newStudents,
    phoneWarningRows,
    potentialNameDuplicates,
    processedRows,
    rowsNotImported,
    sourceRows,
    sourceSkippedRows: 0,
    uniqueNormalizedStudentIds,
    uniqueRawStudentIds,
    unusualNamePartCountRows,
    warningRows,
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

function parseWorksheetRows(sheet: XLSX.WorkSheet, sheetName: string) {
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
      rows: [] as StudentMasterImportRow[],
    };
  }

  const { headerIndex, headerMapping, headerRow, indexByColumn } = headerInfo;
  const rows: StudentMasterImportRow[] = [];

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = (matrix[index] ?? []).map(cellToText);

    rows.push(
      buildStudentMasterRow(
        row,
        headerRow,
        sheetName,
        index + 1,
        indexByColumn,
      ),
    );
  }

  return {
    headerMapping,
    rows,
  };
}

export async function parseLegacyFinanceStudentMasterFeeSetupImport(file: File): Promise<StudentMasterImportParseResult> {
  const detectedFormat = await detectWorkbookFormat(file);
  const checksum = await calculateChecksum(file);
  const workbook = await readWorkbook(file, detectedFormat);
  const worksheetNames = workbook.SheetNames;
  const rows: StudentMasterImportRow[] = [];
  const warnings: string[] = [];
  let headerMapping: ImportHeaderMapping | null = null;
  let profileMatched = false;

  for (const sheetName of worksheetNames) {
    const sheet = workbook.Sheets[sheetName];

    if (!sheet) {
      continue;
    }

    const parsed = parseWorksheetRows(sheet, sheetName);

    if (parsed.headerMapping) {
      profileMatched = true;
      headerMapping = parsed.headerMapping;
      rows.push(...parsed.rows);
    } else {
      warnings.push(`Worksheet "${sheetName}" did not match the ${studentMasterImportProfileName} profile.`);
    }
  }

  if (!profileMatched) {
    return {
      fileInfo: {
        checksum,
        detectedFormat,
        fileName: file.name,
        fileSize: file.size,
        importProfile: "Unknown Import Format",
        uploadTimestamp: new Date(file.lastModified || Date.now()).toISOString(),
        worksheetNames,
        headerMapping: null,
      },
      headerMapping: null,
      rows: [],
      summary: {
        blankNames: 0,
        blankStudentIds: 0,
        blockingRows: 0,
        duplicateGroups: [],
        duplicateNormalizedIdGroups: 0,
        duplicateRows: 0,
        enrollmentConflicts: 0,
        errorRows: 0,
        existingStudents: 0,
        identityConflicts: 0,
        legacyBranchRequiresMappingRows: 0,
        mappedBranchRows: 0,
        missingBranchRows: 0,
        missingIds: 0,
        newStudents: 0,
        phoneWarningRows: 0,
        potentialNameDuplicates: 0,
        processedRows: 0,
        rowsNotImported: 0,
        sourceRows: 0,
        sourceSkippedRows: 0,
        uniqueNormalizedStudentIds: 0,
        uniqueRawStudentIds: 0,
        unusualNamePartCountRows: 0,
        warningRows: 0,
      },
      warnings,
    };
  }

  const { duplicateGroups } = finalizeRows(rows);
  const summary = summarizeRows(rows, duplicateGroups);
  const summaryWarnings = [
    ...warnings,
    `${summary.sourceRows} source row(s) were read from the workbook.`,
    `${summary.uniqueNormalizedStudentIds} unique normalized Student ID(s) were found.`,
  ];

  if (summary.duplicateNormalizedIdGroups > 0) {
    summaryWarnings.push(`${summary.duplicateNormalizedIdGroups} duplicate Student ID group(s) require review.`);
  }

  if (summary.phoneWarningRows > 0) {
    summaryWarnings.push(`${summary.phoneWarningRows} row(s) contain short phone values that should be reviewed.`);
  }

  if (summary.legacyBranchRequiresMappingRows > 0) {
    summaryWarnings.push(`${summary.legacyBranchRequiresMappingRows} row(s) use legacy branch value 4825.`);
  }

  return {
    fileInfo: {
      checksum,
      detectedFormat,
      fileName: file.name,
      fileSize: file.size,
      importProfile: studentMasterImportProfileName,
      uploadTimestamp: new Date(file.lastModified || Date.now()).toISOString(),
      worksheetNames,
      headerMapping,
    },
    headerMapping,
    rows,
    summary,
    warnings: summaryWarnings,
  };
}

export function detectLegacyFinanceStudentMasterHeaderMapping(headerRow: string[]) {
  return buildHeaderMapping(headerRow);
}

export function getLegacyFinanceStudentMasterImportTemplateHeaders() {
  return [...expectedColumns];
}

export function buildLegacyFinanceStudentMasterImportTemplateBlob() {
  return buildTemplateBlob();
}

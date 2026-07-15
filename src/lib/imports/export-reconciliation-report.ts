import * as XLSX from "xlsx";

import type { ImportBatchResult, PeriodicPaymentImportRow } from "@/types/imports";

function buildInfoRows(result: ImportBatchResult) {
  return [
    ["Africa Medical College", "Finance Payment Imports"],
    ["Batch ID", result.batchId],
    ["Import Profile", result.fileInfo.importProfile],
    ["File Name", result.fileInfo.fileName],
    ["Detected File Type", result.fileInfo.detectedFormat],
    ["Checksum", result.fileInfo.checksum],
    ["Upload Time", result.fileInfo.uploadTimestamp],
    ["Worksheet Names", result.fileInfo.worksheetNames.join(", ") || "-"],
    ["Warnings Acknowledged", result.warningsAcknowledged ? "Yes" : "No"],
    ["Reconciliation Confirmed", result.reconciliationConfirmed ? "Yes" : "No"],
    ["Import Status", result.reconciliationStatus],
    ["Source Rows", String(result.summary.sourceRows)],
    ["Processed Rows", String(result.summary.processedRows)],
    ["Importable Rows", String(result.summary.importableRows)],
    ["Clean Rows", String(result.summary.validRows)],
    ["Warning Rows", String(result.summary.warningRows)],
    ["Error Rows", String(result.summary.errorRows)],
    ["Duplicate Rows", String(result.summary.duplicateRows)],
    ["Source Total", String(result.summary.sourceTotal)],
    ["Import Total", String(result.summary.importableTotal)],
    ["Difference", String(result.summary.difference)],
  ];
}

function buildResultRows(rows: PeriodicPaymentImportRow[]) {
  return rows.map((row) => [
    row.sourceRowNumber,
    row.raw.studentId,
    row.normalized.studentId,
    row.raw.student,
    row.legacyGrade,
    row.normalized.paymentPeriod,
    row.normalized.amount ?? "",
    row.raw.feeCategory,
    row.raw.sourceStatus,
    row.normalized.date || row.raw.date,
    row.validationResult,
    row.validationMessages.join(" | "),
  ]);
}

function buildWarningSummaryRows(result: ImportBatchResult) {
  return result.warningSummary.map((item) => [
    item.label,
    String(item.rowCount),
    item.rowNumbers.join(", ") || "-",
    item.description,
  ]);
}

export function createImportReconciliationReportBlob(result: ImportBatchResult) {
  const workbook = XLSX.utils.book_new();
  const infoSheet = XLSX.utils.aoa_to_sheet(buildInfoRows(result));
  const resultSheet = XLSX.utils.aoa_to_sheet([
    [
      "Source Row",
      "Raw Student ID",
      "Normalized Student ID",
      "Student",
      "Legacy Grade",
      "Payment Period",
      "Amount",
      "Student Category",
      "Status",
      "Date",
      "Validation Result",
      "Notes",
    ],
    ...buildResultRows(result.rows),
  ]);
  const warningSheet = XLSX.utils.aoa_to_sheet([
    ["Warning", "Affected Rows", "Affected Row Numbers", "Description"],
    ...buildWarningSummaryRows(result),
  ]);

  infoSheet["!cols"] = [{ wch: 24 }, { wch: 52 }];
  resultSheet["!cols"] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 46 },
  ];
  warningSheet["!cols"] = [{ wch: 34 }, { wch: 14 }, { wch: 22 }, { wch: 52 }];

  XLSX.utils.book_append_sheet(workbook, infoSheet, "Report Info");
  XLSX.utils.book_append_sheet(workbook, warningSheet, "Warning Summary");
  XLSX.utils.book_append_sheet(workbook, resultSheet, "Import Results");

  const binary = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  return new Blob([binary], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function createPeriodicPaymentTemplateBlob() {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["#", "Student", "Grade", "Student Id", "Phone", "Payment Period", "Amount", "Student Category", "Status", "Date"],
  ]);

  sheet["!cols"] = [{ wch: 6 }, { wch: 22 }, { wch: 24 }, { wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Periodic Payment Template");

  const binary = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  return new Blob([binary], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function buildReconciliationReportFileName(fileName: string) {
  const cleanName = fileName.replace(/\.[^.]+$/, "");
  return `${cleanName}_reconciliation.xlsx`;
}

export function formatImportReportDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}

import type {
  ImportValidationSummary,
  PeriodicPaymentImportRow,
} from "@/types/imports";

export function reconcilePeriodicPaymentRows(rows: PeriodicPaymentImportRow[]): ImportValidationSummary {
  const sourceRows = rows.length;
  const validRows = rows.filter((row) => row.validationResult === "Valid").length;
  const warningRows = rows.filter((row) => row.validationResult === "Warning").length;
  const errorRows = rows.filter((row) => row.validationResult === "Error").length;
  const duplicateRows = rows.filter((row) => row.validationResult === "Duplicate").length;
  const importableRows = validRows + warningRows;
  const sourceTotal = rows.reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);
  const importableTotal = rows
    .filter((row) => row.validationResult === "Valid" || row.validationResult === "Warning")
    .reduce((sum, row) => sum + (row.normalized.amount ?? 0), 0);

  return {
    blockingRows: errorRows + duplicateRows,
    difference: sourceTotal - importableTotal,
    duplicateRows,
    errorRows,
    importableRows,
    importableTotal,
    missingRows: 0,
    processedRows: rows.length,
    sourceRows,
    sourceTotal,
    validRows,
    warningRows,
  };
}

export function getImportBlockingReasons(
  summary: ImportValidationSummary,
  importProfile: string,
  warningsAcknowledged: boolean,
) {
  const reasons: string[] = [];

  if (importProfile !== "Periodic Student Payment Import") {
    reasons.push("Unknown Import Format.");
  }

  if (summary.errorRows > 0) {
    reasons.push(`${summary.errorRows} row(s) contain blocking validation errors.`);
  }

  if (summary.duplicateRows > 0) {
    reasons.push(`${summary.duplicateRows} duplicate row(s) require review.`);
  }

  if (summary.sourceRows === 0) {
    reasons.push("No import rows were read from the source file.");
  }

  if (summary.sourceRows !== summary.processedRows) {
    reasons.push("Not every source row was processed.");
  }

  if (summary.difference !== 0) {
    reasons.push("Source totals do not reconcile with importable totals.");
  }

  if (!warningsAcknowledged && summary.warningRows > 0) {
    reasons.push("Warning acknowledgments are required before submission.");
  }

  return reasons;
}

export function buildPrototypeDuplicateFingerprintSet() {
  return new Set(["DRCN/045/24|hidar|1900", "DRPH/036/24|tikimt|2200"]);
}

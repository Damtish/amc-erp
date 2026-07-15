import type {
  ImportValidationSummary,
  PeriodicPaymentImportRow,
  PeriodicPaymentWarningCode,
  PeriodicPaymentWarningSummaryItem,
} from "@/types/imports";

const warningDefinitions: Record<
  Exclude<PeriodicPaymentWarningCode, "duplicate-source" | "duplicate-prototype">,
  { description: string; label: string }
> = {
  "extra-columns": {
    description: "Unexpected worksheet columns require Finance review before reconciliation.",
    label: "Unexpected worksheet columns",
  },
  "legacy-grade-format": {
    description: "Grade values that look like program and intake combinations should be reviewed.",
    label: "Unexpected legacy Grade/program-intake formatting",
  },
  "missing-source-date": {
    description: "The source date placeholder is preserved and must be reviewed before posting.",
    label: "Missing source date represented as --",
  },
  "phone-value": {
    description: "The source phone value is preserved as entered and should be checked.",
    label: "Phone value requires review",
  },
  "student-id-normalized": {
    description: "Student-ID spacing was normalized for matching only and should be reviewed.",
    label: "Student-ID formatting normalized",
  },
  "student-id-prefix": {
    description: "The student-ID prefix should be compared with the official legacy pattern.",
    label: "Suspicious student-ID prefix",
  },
};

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
) {
  const reasons: string[] = [];
  const recognizedImportProfiles = new Set([
    "Periodic Student Payment Import",
    "Legacy Finance Student Master / Fee Setup Import",
  ]);

  if (!recognizedImportProfiles.has(importProfile)) {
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

  return reasons;
}

export function buildPeriodicPaymentWarningSummary(rows: PeriodicPaymentImportRow[]): PeriodicPaymentWarningSummaryItem[] {
  const rowNumbersByCode = new Map<PeriodicPaymentWarningSummaryItem["code"], Set<number>>();

  for (const row of rows) {
    for (const code of row.warningCodes) {
      if (!rowNumbersByCode.has(code)) {
        rowNumbersByCode.set(code, new Set());
      }

      rowNumbersByCode.get(code)?.add(row.sourceRowNumber);
    }
  }

  return Array.from(rowNumbersByCode.entries())
    .filter(([code]) => code in warningDefinitions)
    .map(([code, rowNumbers]) => ({
      code,
      description: warningDefinitions[code as keyof typeof warningDefinitions].description,
      label: warningDefinitions[code as keyof typeof warningDefinitions].label,
      rowCount: rowNumbers.size,
      rowNumbers: Array.from(rowNumbers).sort((left, right) => left - right),
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildPrototypeDuplicateFingerprintSet() {
  return new Set(["DRCN/045/24|hidar|1900", "DRPH/036/24|tikimt|2200"]);
}

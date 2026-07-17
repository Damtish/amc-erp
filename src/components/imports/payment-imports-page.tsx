"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  DailyReceivedPaymentsSection,
  buildDailyPostingReadiness,
  type DailyIssueResolution,
} from "@/components/imports/daily-received-payments-section";
import { useFinanceShell } from "@/components/layout/finance-shell-context";
import { financeStudentRecords } from "@/lib/demo-data";
import { FileUpload } from "@/components/imports/file-upload";
import { ImportPreviewTable } from "@/components/imports/import-preview-table";
import { ImportSummary } from "@/components/imports/import-summary";
import { formatBirr, formatCount } from "@/lib/format";
import { createImportReconciliationReportBlob, createPeriodicPaymentTemplateBlob, buildReconciliationReportFileName, formatImportReportDateTime } from "@/lib/imports/export-reconciliation-report";
import { buildImportAuditEvent, buildImportBatchId, buildImportBatchResult, buildSubmissionRecord } from "@/lib/imports/reconcile-import";
import {
  buildStudentMasterPostingBatchId,
} from "@/lib/imports/student-master-prototype-store";
import {
  loadPrototypeFinanceStudentDetailsFromIndexedDb,
  loadPrototypeStudentMasterExistingStudentIds,
  postPrototypeStudentMasterBatchToIndexedDb,
  usePrototypeStudentMasterStore,
} from "@/lib/imports/student-master-indexeddb";
import { parseLegacyDailyReceivedPaymentsImport, legacyDailyReceivedPaymentsImportProfileName } from "@/lib/imports/legacy-daily-received-payments-import";
import { parsePeriodicPaymentImport, getPeriodicPaymentImportTemplateHeaders, periodicPaymentImportProfileName } from "@/lib/imports/periodic-payment-parser";
import { parseLegacyFinanceStudentMasterFeeSetupImport, studentMasterImportProfileName } from "@/lib/imports/student-master-import";
import {
  legacyDailyReceivedPaymentsImportModeName,
  loadLegacyDailyReceivedPaymentsBatchesFromIndexedDb,
  loadPrototypeDailyReceivedPaymentsHistorySnapshot,
  postLegacyDailyReceivedPaymentsBatchToIndexedDb,
  usePrototypeDailyReceivedPaymentsStore,
} from "@/lib/imports/daily-received-payments-indexeddb";
import { detectCsvDelimiter, detectCsvEncoding } from "@/lib/imports/csv-utils";
import type {
  ImportAuditEvent,
  ImportBatchResult,
  ImportBatchSubmissionRecord,
  ImportFileInfo,
  ImportPreviewFilter,
  PeriodicPaymentImportRow,
  PeriodicPaymentWarningCode,
} from "@/types/imports";
import type { LegacyDailyReceivedPaymentsImportParseResult } from "@/types/received-transactions";
import type { LegacyDailyReceivedPaymentBatchRecord } from "@/types/received-transactions";
import type { LegacyDailyReceivedPaymentsImportKnownStudent, LegacyDailyReceivedPaymentsImportMode } from "@/types/received-transactions";
import type {
  StudentMasterDuplicateGroup,
  StudentMasterImportParseResult,
  StudentMasterImportRow,
  StudentMasterReviewedFieldSelection,
} from "@/types/student-master";

const maxFileSizeLabel = "10 MB";
type PendingFileInfo = {
  fileName: string;
  fileSize: number;
};

type ImportProfileHint = "daily" | "periodic" | "student-master" | null;

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

type WorkflowStep = "Upload" | "Validate" | "Review" | "Reconcile" | "Submit";

function formatWorkflowStatus(step: WorkflowStep, status: string) {
  return { step, status };
}

function createUploadStageLogger(fileName: string) {
  const startedAt = performance.now();

  return {
    log(stage: string, startedAtMs: number) {
      const duration = performance.now() - startedAtMs;
      console.info(`[Upload Timing] ${fileName} - ${stage}: ${duration.toFixed(1)}ms`);
      return duration;
    },
    logTotal(stage: string) {
      const duration = performance.now() - startedAt;
      console.info(`[Upload Timing] ${fileName} - ${stage}: ${duration.toFixed(1)}ms`);
      return duration;
    },
  };
}

function normalizeUploadHeaderKey(value: string) {
  return value.trim().replace(/^["']|["']$/g, "").toLowerCase().replace(/\s+/g, " ");
}

async function detectCsvImportProfileHint(file: File): Promise<ImportProfileHint> {
  const buffer = await file.slice(0, 4096).arrayBuffer();
  const encoding = detectCsvEncoding(buffer);
  const sampleText = new TextDecoder(encoding).decode(buffer).replace(/^\uFEFF/, "");
  const delimiter = detectCsvDelimiter(sampleText);
  const firstLine = sampleText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (!firstLine) {
    return null;
  }

  const headerSet = new Set(firstLine.split(delimiter).map(normalizeUploadHeaderKey));
  const hasAllHeaders = (headers: string[]) => headers.every((header) => headerSet.has(normalizeUploadHeaderKey(header)));

  if (hasAllHeaders(["name", "phone", "paymentStatus", "studentId", "Bills", "grade", "reference", "merchantReference", "totalAmount", "registeredOn", "paidOn"])) {
    return "daily";
  }

  if (hasAllHeaders(["#", "Student", "Grade", "Student Id", "Phone", "Payment Period", "Amount", "Student Category", "Status", "Date"])) {
    return "periodic";
  }

  if (hasAllHeaders(["Name", "Phone", "Student Id", "Grade", "Branch", "Student Category"])) {
    return "student-master";
  }

  return null;
}

function RowDetailValue({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-1 break-words font-medium text-slate-950">{value}</p>
    </div>
  );
}

function ImportMetric({
  label,
  tone = "bg-slate-50",
  value,
}: {
  label: string;
  tone?: string;
  value: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 p-4 ${tone}`}>
      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

type StudentMasterStatusTone = "emerald" | "amber" | "rose" | "slate";
type StudentMasterDuplicateDisplayClassification =
  | "Blocking Identity Conflict"
  | "Enrollment/Program Conflict"
  | "Exact Duplicate"
  | "Formatting-Only Duplicate";

type StudentMasterResolutionDecision =
  | "Keep Record A"
  | "Keep Record B"
  | "Merge After Review"
  | "Mark as Separate IDs Required"
  | "Defer Resolution";

type StudentMasterResolutionStatus = "Resolved" | "Deferred" | "Unresolved";

type StudentMasterSavedResolution = {
  decision: StudentMasterResolutionDecision;
  duplicateGroupId: string;
  originalSourceRecords: StudentMasterImportRow[];
  reviewedFieldSelections: StudentMasterReviewedFieldSelection[];
  reason: string;
  reviewedAt: string;
  reviewer: string;
  sourceRowNumbers: number[];
  status: StudentMasterResolutionStatus;
};

type StudentMasterDuplicateGroupDetail = StudentMasterDuplicateGroup & {
  displayClassification: StudentMasterDuplicateDisplayClassification;
  resolution?: StudentMasterSavedResolution;
  resolutionStatus: StudentMasterResolutionStatus;
  rows: StudentMasterImportRow[];
};

function classifyStudentMasterDuplicateGroup(rows: StudentMasterImportRow[]): StudentMasterDuplicateDisplayClassification {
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
    return "Blocking Identity Conflict";
  }

  if (uniqueEnrollments.size > 1) {
    return "Enrollment/Program Conflict";
  }

  return uniqueRawRows.size === 1 ? "Exact Duplicate" : "Formatting-Only Duplicate";
}

function formatStudentMasterDuplicateGroupLabel(classification: StudentMasterDuplicateDisplayClassification) {
  switch (classification) {
    case "Blocking Identity Conflict":
      return "Blocking identity conflict";
    case "Enrollment/Program Conflict":
      return "Enrollment/program conflict";
    case "Exact Duplicate":
      return "Exact duplicate";
    case "Formatting-Only Duplicate":
      return "Formatting-only duplicate";
  }
}

function getStudentMasterStatusTone(status: string): StudentMasterStatusTone {
  if (status === "Conflict Resolution Required") {
    return "amber";
  }

  if (status === "Review Required") {
    return "amber";
  }

  if (status === "Ready to Submit" || status === "Ready to Post" || status === "Posted") {
    return "emerald";
  }

  return "slate";
}

function getStudentMasterBranchBucket(row: StudentMasterImportRow) {
  const trimmed = row.raw.branch.trim();

  if (!trimmed || trimmed === "-") {
    return "Missing or Unassigned Branch";
  }

  if (trimmed === "4825") {
    return "Legacy Branch Requires Mapping";
  }

  return "Mapped Branch";
}

function getStudentMasterPhoneBucket(row: StudentMasterImportRow) {
  const trimmed = row.raw.phone.trim();

  if (trimmed === "4825" || trimmed === "999" || trimmed === "9") {
    return trimmed;
  }

  return "Standard Phone Value";
}

function getStudentMasterResolutionStatusLabel(status: StudentMasterResolutionStatus) {
  return status;
}

function getStudentMasterResolutionReviewTimestampLabel() {
  return "Timestamp will be recorded when this decision is saved.";
}

const studentMasterMergeFieldKeys = [
  "fullName",
  "phone",
  "program",
  "intakeSection",
  "branch",
  "studentCategory",
] as const;

type StudentMasterMergeFieldKey = (typeof studentMasterMergeFieldKeys)[number];

function getStudentMasterMergeFieldLabel(field: StudentMasterMergeFieldKey) {
  switch (field) {
    case "fullName":
      return "Full name";
    case "phone":
      return "Phone";
    case "program":
      return "Program";
    case "intakeSection":
      return "Intake/Section";
    case "branch":
      return "Branch";
    case "studentCategory":
      return "Student Category";
  }
}

function getStudentMasterMergeFieldValue(row: StudentMasterImportRow, field: StudentMasterMergeFieldKey) {
  switch (field) {
    case "fullName":
      return row.raw.fullName || "-";
    case "phone":
      return row.raw.phone || "-";
    case "program":
      return row.normalized.gradeProgram || row.raw.grade || "-";
    case "intakeSection":
      return row.normalized.gradeIntakeSection || row.raw.grade || "-";
    case "branch":
      return row.normalized.branch || row.raw.branch || "-";
    case "studentCategory":
      return row.raw.studentCategory || "-";
  }
}

function buildStudentMasterReviewedFieldSelections(
  selections: Record<StudentMasterMergeFieldKey, "Record A" | "Record B" | "">,
): StudentMasterReviewedFieldSelection[] {
  return studentMasterMergeFieldKeys
    .filter((field) => selections[field])
    .map((field) => ({
      field,
      source: selections[field] as "Record A" | "Record B",
    }));
}

export function PaymentImportsPage() {
  const { generatedBy, userRole } = useFinanceShell();
  const { store: prototypeStudentMasterRuntime } = usePrototypeStudentMasterStore();
  const { store: prototypeDailyReceivedPaymentsRuntime } = usePrototypeDailyReceivedPaymentsStore();
  const [fileInfo, setFileInfo] = useState<ImportFileInfo | null>(null);
  const [pendingFileInfo, setPendingFileInfo] = useState<PendingFileInfo | null>(null);
  const [rows, setRows] = useState<PeriodicPaymentImportRow[]>([]);
  const [studentMasterResult, setStudentMasterResult] = useState<StudentMasterImportParseResult | null>(null);
  const [dailyResult, setDailyResult] = useState<LegacyDailyReceivedPaymentsImportParseResult | null>(null);
  const [dailyPostedBatches, setDailyPostedBatches] = useState<LegacyDailyReceivedPaymentBatchRecord[]>([]);
  const [duplicateDailyImportNotice, setDuplicateDailyImportNotice] = useState<{
    batchId: string;
    fileName: string;
    postedAt: string;
  } | null>(null);
  const [postedStudentLookup, setPostedStudentLookup] = useState<LegacyDailyReceivedPaymentsImportKnownStudent[]>([]);
  const [dailyImportMode, setDailyImportMode] = useState<LegacyDailyReceivedPaymentsImportMode>(legacyDailyReceivedPaymentsImportModeName);
  const [parserWarnings, setParserWarnings] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewFilter, setPreviewFilter] = useState<ImportPreviewFilter>("All");
  const [warningsAcknowledged, setWarningsAcknowledged] = useState(false);
  const [warningsReviewed, setWarningsReviewed] = useState(false);
  const [reconciliationConfirmed, setReconciliationConfirmed] = useState(false);
  const [currentBatchId, setCurrentBatchId] = useState("");
  const [selectedRow, setSelectedRow] = useState<PeriodicPaymentImportRow | null>(null);
  const [selectedWarningCategory, setSelectedWarningCategory] = useState<PeriodicPaymentWarningCode | null>(null);
  const [selectedStudentMasterGroupId, setSelectedStudentMasterGroupId] = useState<string | null>(null);
  const [studentMasterDialogMode, setStudentMasterDialogMode] = useState<"new" | "view" | "edit">("new");
  const [branchMappingReviewOpen, setBranchMappingReviewOpen] = useState(false);
  const [conflictReviewDraft, setConflictReviewDraft] = useState<{
    decision: StudentMasterResolutionDecision | "";
    reason: string;
    fieldSelections: Record<StudentMasterMergeFieldKey, "Record A" | "Record B" | "">;
  }>({
    decision: "",
    reason: "",
    fieldSelections: {
      branch: "",
      fullName: "",
      intakeSection: "",
      phone: "",
      program: "",
      studentCategory: "",
    },
  });
  const [studentMasterResolutions, setStudentMasterResolutions] = useState<Record<string, StudentMasterSavedResolution>>({});
  const [studentMasterResolutionNotice, setStudentMasterResolutionNotice] = useState("");
  const [studentMasterResolutionDiscardOpen, setStudentMasterResolutionDiscardOpen] = useState(false);
  const [studentMasterResolutionDirty, setStudentMasterResolutionDirty] = useState(false);
  const [studentMasterResolutionError, setStudentMasterResolutionError] = useState("");
  const [studentMasterWarningsAcknowledged, setStudentMasterWarningsAcknowledged] = useState(false);
  const [studentMasterDuplicateHandlingAcknowledged, setStudentMasterDuplicateHandlingAcknowledged] = useState(false);
  const [studentMasterPostingNotice, setStudentMasterPostingNotice] = useState("");
  const [studentMasterPostingSummary, setStudentMasterPostingSummary] = useState<{
    batchId: string;
    createdCount: number;
    existingCount: number;
    fileName: string;
    postedAt: string;
    recordCount: number;
  } | null>(null);
  const [prototypeStudentMasterExistingIds, setPrototypeStudentMasterExistingIds] = useState<Set<string>>(new Set());
  const [submittedBatch, setSubmittedBatch] = useState<ImportBatchSubmissionRecord | null>(null);
  const [auditEvent, setAuditEvent] = useState<ImportAuditEvent | null>(null);
  const studentMasterGroupButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedRow(null);
        setSelectedStudentMasterGroupId(null);
        setBranchMappingReviewOpen(false);
        setStudentMasterResolutionDiscardOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void loadPrototypeStudentMasterExistingStudentIds()
      .then((ids) => {
        if (!cancelled) {
          setPrototypeStudentMasterExistingIds(ids);
        }
      })
      .catch((error) => {
        console.warn("Unable to load the prototype Student Master IDs from IndexedDB.", error);
        if (!cancelled) {
          setPrototypeStudentMasterExistingIds(new Set());
        }
      });

    return () => {
      cancelled = true;
    };
  }, [prototypeStudentMasterRuntime.lastUpdatedVersion]);

  useEffect(() => {
    let cancelled = false;

    void loadPrototypeFinanceStudentDetailsFromIndexedDb()
      .then((students) => {
        if (cancelled) {
          return;
        }

        setPostedStudentLookup(
          students.map((student) => ({
            fullName: student.fullName,
            sourceKind: student.recordStatus === "Posted" ? "Committed Student Master" : "Prototype Demo Data",
            studentId: student.normalizedStudentId || student.canonicalStudentId || student.id,
          })),
        );
      })
      .catch((error) => {
        console.warn("Unable to load committed Finance students from IndexedDB.", error);
        if (!cancelled) {
          setPostedStudentLookup([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [prototypeStudentMasterRuntime.lastUpdatedVersion]);

  useEffect(() => {
    let cancelled = false;

    void loadLegacyDailyReceivedPaymentsBatchesFromIndexedDb()
      .then((batches) => {
        if (!cancelled) {
          setDailyPostedBatches(batches);
        }
      })
      .catch((error) => {
        console.warn("Unable to load posted daily payment batches from IndexedDB.", error);
        if (!cancelled) {
          setDailyPostedBatches([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [prototypeDailyReceivedPaymentsRuntime.lastUpdatedVersion]);

  const currentBatch = useMemo<ImportBatchResult | null>(() => {
    if (!fileInfo || !currentBatchId) {
      return null;
    }

    return buildImportBatchResult({
      batchId: currentBatchId,
      fileInfo,
      rows,
      reconciliationConfirmed,
      warningsAcknowledged,
    });
  }, [currentBatchId, fileInfo, reconciliationConfirmed, rows, warningsAcknowledged]);

  const summary = currentBatch?.summary ?? {
    blockingRows: 0,
    difference: 0,
    duplicateRows: 0,
    errorRows: 0,
    importableRows: 0,
    importableTotal: 0,
    missingRows: 0,
    processedRows: 0,
    sourceRows: 0,
    sourceTotal: 0,
    validRows: 0,
    warningRows: 0,
  };
  const blockingReasons = currentBatch?.blockingReasons ?? [];
  const reconciliationStatus = currentBatch?.reconciliationStatus ?? "Import Blocked";
  const validationNotes = [...parserWarnings, ...blockingReasons];
  const hasSelectedFile = Boolean(fileInfo || pendingFileInfo);
  const isPeriodicImport = fileInfo?.importProfile === periodicPaymentImportProfileName;
  const isStudentMasterImport = fileInfo?.importProfile === studentMasterImportProfileName;
  const isDailyImport = fileInfo?.importProfile === legacyDailyReceivedPaymentsImportProfileName;
  const hasProcessedFile = Boolean(fileInfo && !isProcessing);
  const hasProcessedPeriodicFile = Boolean(fileInfo && !isProcessing && isPeriodicImport);
  const warningSummary = currentBatch?.warningSummary ?? [];
  const warningSummaryReviewed = warningsReviewed;
  const selectedWarningLabel = warningSummary.find((item) => item.code === selectedWarningCategory)?.label ?? null;
  const reconciliationReady = Boolean(
    currentBatch &&
      currentBatch.summary.sourceRows > 0 &&
      currentBatch.summary.sourceRows === currentBatch.summary.processedRows &&
      currentBatch.summary.difference === 0 &&
      currentBatch.summary.errorRows === 0,
  );
  const studentMasterDecoratedResult = useMemo(() => {
    if (!studentMasterResult) {
      return null;
    }

    const rows: StudentMasterImportRow[] = studentMasterResult.rows.map((row): StudentMasterImportRow => {
      const canonicalStudentId = row.normalized.studentId || row.raw.studentId;
      const isExistingPrototypeStudent = prototypeStudentMasterExistingIds.has(canonicalStudentId);

      if (!isExistingPrototypeStudent) {
        return {
          ...row,
          duplicateInPrototypeDataset: false,
        };
      }

      const existingMessage = "This Student ID already exists in the posted prototype dataset.";

      return {
        ...row,
        duplicateInPrototypeDataset: true,
        matchResult: "Already Exists" as const,
        notes: row.notes.includes(existingMessage) ? [...row.notes] : [...row.notes, existingMessage],
        validationMessages: row.validationMessages.includes(existingMessage)
          ? [...row.validationMessages]
          : [...row.validationMessages, existingMessage],
        validationResult: row.validationResult === "Error" ? "Error" : ("Duplicate" as const),
      };
    });

    return {
      ...studentMasterResult,
      rows,
      summary: {
        ...studentMasterResult.summary,
        existingStudents: rows.filter((row) => row.duplicateInPrototypeDataset).length,
        rowsNotImported: studentMasterResult.summary.rowsNotImported + rows.filter((row) => row.duplicateInPrototypeDataset).length,
      },
    };
  }, [prototypeStudentMasterExistingIds, studentMasterResult]);
  const studentMasterReview = useMemo(() => {
    if (!studentMasterDecoratedResult) {
      return null;
    }

    const rowsBySourceRowNumber = new Map(studentMasterDecoratedResult.rows.map((row) => [row.sourceRowNumber, row] as const));
    const duplicateGroupDetails: StudentMasterDuplicateGroupDetail[] = studentMasterDecoratedResult.summary.duplicateGroups.map((group) => {
      const rows = group.rowNumbers
        .map((rowNumber) => rowsBySourceRowNumber.get(rowNumber))
        .filter((row): row is StudentMasterImportRow => Boolean(row));
      const savedResolution = studentMasterResolutions[group.normalizedStudentId] ?? null;
      const resolutionStatus: StudentMasterResolutionStatus = savedResolution
        ? savedResolution.status
        : "Unresolved";

      return {
        ...group,
        displayClassification: classifyStudentMasterDuplicateGroup(rows),
        resolution: savedResolution ?? undefined,
        resolutionStatus,
        rows,
      };
    });

    const rowsWithAtLeastOneWarning = studentMasterDecoratedResult.rows.filter((row) => row.validationMessages.length > 0);
    const totalWarningMessages = studentMasterDecoratedResult.rows.reduce((total, row) => total + row.validationMessages.length, 0);
    const branchCounts = {
      mapped: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterBranchBucket(row) === "Mapped Branch").length,
      legacyMapping: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterBranchBucket(row) === "Legacy Branch Requires Mapping").length,
      missingOrUnassigned: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterBranchBucket(row) === "Missing or Unassigned Branch").length,
    };
    const phoneCounts = {
      phone9: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterPhoneBucket(row) === "9").length,
      phone4825: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterPhoneBucket(row) === "4825").length,
      phone999: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterPhoneBucket(row) === "999").length,
      standard: studentMasterDecoratedResult.rows.filter((row) => getStudentMasterPhoneBucket(row) === "Standard Phone Value").length,
    };
    const warningCategories = [
      {
        count: phoneCounts.phone9,
        label: "Legacy phone value 9",
        note: "Short or legacy phone values are preserved exactly.",
      },
      {
        count: phoneCounts.phone4825,
        label: "Legacy phone value 4825",
        note: "Short or legacy phone values are preserved exactly.",
      },
      {
        count: phoneCounts.phone999,
        label: "Legacy phone value 999",
        note: "Short or legacy phone values are preserved exactly.",
      },
      {
        count: branchCounts.missingOrUnassigned,
        label: "Missing or unassigned branch",
        note: "Rows with '-' or blank branch values remain unassigned.",
      },
      {
        count: branchCounts.legacyMapping,
        label: "Legacy branch requires mapping",
        note: "The raw branch value 4825 requires review before create.",
      },
      {
        count: studentMasterDecoratedResult.rows.filter((row) => row.nameSplit.partCount > 3).length,
        label: "Unusual name-part count",
        note: "Long names are preserved and reviewed for display splitting only.",
      },
      {
        count: studentMasterDecoratedResult.rows.filter((row) => row.notes.some((note) => note.includes("legacy Grade value could not be split"))).length,
        label: "Grade/program parsing requires review",
        note: "Unparsed legacy grade values should be checked manually.",
      },
      {
        count: studentMasterDecoratedResult.rows.filter((row) => row.raw.studentCategory.trim().length > 0).length,
        label: "Student-category mapping requires review",
        note: "Legacy fee categories remain raw until mapping is confirmed.",
      },
      {
        count: studentMasterDecoratedResult.rows.filter((row) => row.raw.studentId.trim() !== row.normalized.studentId).length,
        label: "Student-ID normalization applied",
        note: "Normalized IDs are kept alongside the raw source IDs.",
      },
      {
        count: studentMasterDecoratedResult.rows.filter((row) => row.duplicateInPrototypeDataset).length,
        label: "Existing prototype students",
        note: "Rows already posted to the prototype Student Records dataset are marked as existing.",
      },
    ];

    const rowsInsideDuplicateIdGroups = duplicateGroupDetails.reduce((total, group) => total + group.rowCount, 0);
    const duplicateRowsNotRecreated = duplicateGroupDetails.reduce((total, group) => total + Math.max(0, group.rowCount - 1), 0);
    const blockingIdentityConflictGroups = duplicateGroupDetails.filter((group) => group.displayClassification === "Blocking Identity Conflict");
    const enrollmentConflictGroups = duplicateGroupDetails.filter((group) => group.displayClassification === "Enrollment/Program Conflict");
    const exactDuplicateGroups = duplicateGroupDetails.filter((group) => group.displayClassification === "Exact Duplicate");
    const formattingOnlyDuplicateGroups = duplicateGroupDetails.filter((group) => group.displayClassification === "Formatting-Only Duplicate");
    const unresolvedBlockingIdentityConflictGroups = blockingIdentityConflictGroups.filter((group) => group.resolutionStatus === "Unresolved");
    const resolvedIdentityConflictGroups = blockingIdentityConflictGroups.filter((group) => group.resolutionStatus === "Resolved");
    const deferredConflictGroups = duplicateGroupDetails.filter(
      (group) => group.resolutionStatus === "Deferred" && group.displayClassification === "Blocking Identity Conflict",
    );
    const duplicateGroupsReviewed = duplicateGroupDetails.filter((group) => Boolean(group.resolution)).length;
    const deferredIdentityConflictRows = deferredConflictGroups.reduce((total, group) => total + group.rowCount, 0);
    const blockingGroupsStillPending = unresolvedBlockingIdentityConflictGroups.length > 0 || deferredConflictGroups.length > 0;
    const requiresWarningAcknowledgement = studentMasterDecoratedResult.summary.warningRows > 0 && !studentMasterWarningsAcknowledged;
    const requiresDuplicateAcknowledgement = duplicateGroupDetails.length > 0 && !studentMasterDuplicateHandlingAcknowledged;
    const status = blockingGroupsStillPending
      ? "Conflict Resolution Required"
      : requiresWarningAcknowledgement || requiresDuplicateAcknowledgement
        ? "Review Required"
        : "Ready to Post";

    return {
      branchCounts,
      blockingIdentityConflictGroups,
      duplicateGroupDetails,
      duplicateRowsNotRecreated,
      enrollmentConflictGroups,
      exactDuplicateGroups,
      formattingOnlyDuplicateGroups,
      deferredConflictGroups,
      duplicateGroupsReviewed,
      phoneCounts,
      existingPrototypeStudents: studentMasterDecoratedResult.rows.filter((row) => row.duplicateInPrototypeDataset).length,
      readyToCreateRows: studentMasterDecoratedResult.rows.filter((row) => row.matchResult === "New Student").length,
      requiresEnrollmentReviewRows: enrollmentConflictGroups.reduce((total, group) => total + group.rowCount, 0),
      requiresIdentityResolutionRows: unresolvedBlockingIdentityConflictGroups.reduce((total, group) => total + group.rowCount, 0),
      rowsInsideDuplicateIdGroups,
      rowsWithAtLeastOneWarning: rowsWithAtLeastOneWarning.length,
      resolvedIdentityConflictGroups,
      unresolvedBlockingIdentityConflictGroups,
      deferredIdentityConflictRows,
      status,
      statusStep: blockingGroupsStillPending ? "Validate" : requiresWarningAcknowledgement || requiresDuplicateAcknowledgement ? "Review" : "Submit",
      statusTone: getStudentMasterStatusTone(status),
      totalWarningMessages,
      warningCategories,
    };
  }, [studentMasterDecoratedResult, studentMasterDuplicateHandlingAcknowledged, studentMasterResolutions, studentMasterWarningsAcknowledged]);
  const workflowState = useMemo(() => {
    if (isStudentMasterImport) {
      if (studentMasterPostingSummary) {
        return formatWorkflowStatus("Submit", "Posted");
      }

      if (!studentMasterReview) {
        return formatWorkflowStatus("Validate", "Reading workbook");
      }

      if (studentMasterReview.status === "Conflict Resolution Required") {
        return formatWorkflowStatus("Validate", "Conflict Resolution Required");
      }

      if (studentMasterReview.status === "Review Required") {
        return formatWorkflowStatus("Review", "Review Required");
      }

      return formatWorkflowStatus("Submit", "Ready to Post");
    }

    if (isDailyImport) {
      if (!dailyResult) {
        return formatWorkflowStatus("Validate", "Reading workbook");
      }

      if (dailyResult.summary.errorRows > 0) {
        return formatWorkflowStatus("Validate", "Import blocked");
      }

      if (
        dailyResult.summary.warningRows > 0 ||
        dailyResult.summary.reviewRequiredRows > 0 ||
        dailyResult.summary.reviewRequiredTotal > 0
      ) {
        return formatWorkflowStatus("Review", "Review required");
      }

      return formatWorkflowStatus("Submit", "Ready to submit");
    }

    if (isProcessing) {
      return formatWorkflowStatus("Validate", "Reading workbook");
    }

    if (!hasSelectedFile) {
      return formatWorkflowStatus("Upload", "Waiting for file");
    }

    if (!fileInfo || !currentBatch) {
      if (pendingFileInfo && parserWarnings.length > 0 && !isProcessing) {
        return formatWorkflowStatus("Validate", "Import blocked");
      }

      return formatWorkflowStatus("Validate", "Reading workbook");
    }

    if (currentBatch.summary.errorRows > 0 || blockingReasons.length > 0) {
      return formatWorkflowStatus("Validate", "Import blocked");
    }

    if (currentBatch.reconciliationStatus === "Review Required") {
      return formatWorkflowStatus("Review", "Review Required");
    }

    if (currentBatch.reconciliationStatus === "Ready to Reconcile") {
      return formatWorkflowStatus("Reconcile", "Ready to Reconcile");
    }

    if (currentBatch.reconciliationStatus === "Ready to Submit" && warningsAcknowledged) {
      return formatWorkflowStatus("Submit", "Ready to Submit");
    }

    return formatWorkflowStatus("Submit", "Ready to Submit");
  }, [
    blockingReasons.length,
    currentBatch,
    fileInfo,
    hasSelectedFile,
    isProcessing,
    parserWarnings.length,
    pendingFileInfo,
    studentMasterReview,
    studentMasterPostingSummary,
    dailyResult,
    warningsAcknowledged,
    isStudentMasterImport,
    isDailyImport,
  ]);

  const studentMasterDisplayStatus = studentMasterPostingSummary ? workflowState.status : studentMasterReview?.status ?? workflowState.status;
  const studentMasterDisplayStatusTone = getStudentMasterStatusTone(studentMasterDisplayStatus);

  const selectedStudentMasterDuplicateGroup = useMemo(() => {
    if (!studentMasterReview || !selectedStudentMasterGroupId) {
      return null;
    }

    return studentMasterReview.duplicateGroupDetails.find(
      (group) => group.normalizedStudentId === selectedStudentMasterGroupId,
    ) ?? null;
  }, [selectedStudentMasterGroupId, studentMasterReview]);

  const selectedStudentMasterResolution = selectedStudentMasterDuplicateGroup?.resolution ?? null;
  const selectedStudentMasterMergeRowA = selectedStudentMasterDuplicateGroup?.rows[0] ?? null;
  const selectedStudentMasterMergeRowB = selectedStudentMasterDuplicateGroup?.rows[1] ?? selectedStudentMasterMergeRowA;
  const selectedStudentMasterMergeFields =
    selectedStudentMasterMergeRowA && selectedStudentMasterMergeRowB
      ? studentMasterMergeFieldKeys.filter(
          (field) => getStudentMasterMergeFieldValue(selectedStudentMasterMergeRowA, field) !== getStudentMasterMergeFieldValue(selectedStudentMasterMergeRowB, field),
        )
      : [];
  const selectedStudentMasterIsDirty = Boolean(
    selectedStudentMasterDuplicateGroup &&
      studentMasterDialogMode === "edit" &&
      (
        studentMasterResolutionDirty ||
        conflictReviewDraft.decision !== (selectedStudentMasterResolution?.decision ?? "") ||
        conflictReviewDraft.reason.trim() !== (selectedStudentMasterResolution?.reason ?? "") ||
        studentMasterMergeFieldKeys.some(
          (field) =>
            conflictReviewDraft.fieldSelections[field] !==
            (selectedStudentMasterResolution?.reviewedFieldSelections.find((item) => item.field === field)?.source ?? ""),
        )
      ),
  );

  function openStudentMasterResolutionDialog(
    groupId: string,
    mode: "new" | "view" | "edit",
  ) {
    const group = studentMasterReview?.duplicateGroupDetails.find((item) => item.normalizedStudentId === groupId) ?? null;
    const savedResolution = group?.resolution ?? null;
    const savedFieldSelections = savedResolution?.reviewedFieldSelections ?? [];

    setSelectedStudentMasterGroupId(groupId);
    setStudentMasterDialogMode(mode);
    setStudentMasterResolutionDiscardOpen(false);
    setStudentMasterResolutionError("");
    setStudentMasterResolutionNotice("");
    setStudentMasterResolutionDirty(false);
    setConflictReviewDraft({
      decision: mode === "view" ? (savedResolution?.decision ?? "") : (savedResolution?.decision ?? ""),
      reason: mode === "view" ? (savedResolution?.reason ?? "") : (savedResolution?.reason ?? ""),
      fieldSelections: studentMasterMergeFieldKeys.reduce((accumulator, field) => {
        const selected = savedFieldSelections.find((item) => item.field === field)?.source ?? "";
        accumulator[field] = selected;
        return accumulator;
      }, {
        branch: "",
        fullName: "",
        intakeSection: "",
        phone: "",
        program: "",
        studentCategory: "",
      } as Record<StudentMasterMergeFieldKey, "Record A" | "Record B" | "">),
    });
  }

  function getStudentMasterResolvedRowsForGroup(group: StudentMasterDuplicateGroupDetail | null) {
    return group?.rows ?? [];
  }

  const knownStudentsForDailyImport = useMemo(() => {
    const knownStudents: LegacyDailyReceivedPaymentsImportKnownStudent[] = financeStudentRecords.map((student) => ({
      fullName: `${student.firstName} ${student.middleName} ${student.lastName}`.replace(/\s+/g, " ").trim(),
      sourceKind: "Prototype Demo Data",
      studentId: student.id,
    }));

    for (const student of postedStudentLookup) {
      knownStudents.push(student);
    }

    return knownStudents;
  }, [postedStudentLookup]);

  function resetState() {
    setFileInfo(null);
    setPendingFileInfo(null);
    setRows([]);
    setStudentMasterResult(null);
    setDailyResult(null);
    setDuplicateDailyImportNotice(null);
    setDailyImportMode(legacyDailyReceivedPaymentsImportModeName);
    setParserWarnings([]);
    setWarningsAcknowledged(false);
    setWarningsReviewed(false);
    setReconciliationConfirmed(false);
    setCurrentBatchId("");
    setPreviewFilter("All");
    setSelectedRow(null);
    setSelectedWarningCategory(null);
    setSelectedStudentMasterGroupId(null);
    setStudentMasterDialogMode("new");
    setBranchMappingReviewOpen(false);
    setStudentMasterResolutions({});
    setStudentMasterResolutionNotice("");
    setStudentMasterResolutionDiscardOpen(false);
    setStudentMasterResolutionDirty(false);
    setStudentMasterResolutionError("");
    setConflictReviewDraft({
      decision: "",
      reason: "",
      fieldSelections: {
        branch: "",
        fullName: "",
        intakeSection: "",
        phone: "",
        program: "",
        studentCategory: "",
      },
    });
    setSubmittedBatch(null);
    setAuditEvent(null);
    setStudentMasterWarningsAcknowledged(false);
    setStudentMasterDuplicateHandlingAcknowledged(false);
    setStudentMasterPostingNotice("");
    setStudentMasterPostingSummary(null);
  }

  async function handleFileSelected(file: File) {
    const selectedAt = new Date();
    const uploadTiming = createUploadStageLogger(file.name);
    setPendingFileInfo({ fileName: file.name, fileSize: file.size });
    setIsProcessing(true);
    setSubmittedBatch(null);
    setAuditEvent(null);
    setWarningsAcknowledged(false);
    setWarningsReviewed(false);
    setReconciliationConfirmed(false);
    setPreviewFilter("All");
    setSelectedRow(null);
    setSelectedWarningCategory(null);
    setSelectedStudentMasterGroupId(null);
    setStudentMasterDialogMode("new");
    setBranchMappingReviewOpen(false);
    setStudentMasterResolutionDiscardOpen(false);
    setStudentMasterResolutionDirty(false);
    setStudentMasterResolutionError("");
    setConflictReviewDraft({
      decision: "",
      reason: "",
      fieldSelections: {
        branch: "",
        fullName: "",
        intakeSection: "",
        phone: "",
        program: "",
        studentCategory: "",
      },
    });
    setDailyResult(null);
    setDailyImportMode(legacyDailyReceivedPaymentsImportModeName);
    setStudentMasterWarningsAcknowledged(false);
    setStudentMasterDuplicateHandlingAcknowledged(false);
    setStudentMasterPostingNotice("");
    setStudentMasterPostingSummary(null);
    setDuplicateDailyImportNotice(null);

    try {
      const csvProfileHint = (await detectCsvImportProfileHint(file).catch(() => null)) as ImportProfileHint;
      const parserOrder: Array<"daily" | "periodic" | "student-master"> =
        csvProfileHint === "daily"
          ? ["daily", "periodic", "student-master"]
          : csvProfileHint === "periodic"
            ? ["periodic", "student-master", "daily"]
            : csvProfileHint === "student-master"
              ? ["student-master", "daily", "periodic"]
              : ["daily", "periodic", "student-master"];

      for (const parserType of parserOrder) {
        if (parserType === "daily") {
          const historicalSnapshotStart = performance.now();
          const seedHistory = await loadPrototypeDailyReceivedPaymentsHistorySnapshot().catch(() => null);
          uploadTiming.log("Historical snapshot load", historicalSnapshotStart);

          const parseStart = performance.now();
          const dailyParsed = await parseLegacyDailyReceivedPaymentsImport(file, {
            knownStudents: knownStudentsForDailyImport,
            seedHistory,
          });
          uploadTiming.log("CSV parse", parseStart);

          if (dailyParsed.fileInfo.importProfile === legacyDailyReceivedPaymentsImportProfileName) {
            const duplicateBatch =
              dailyPostedBatches.find(
                (batch) => batch.fileChecksum === dailyParsed.fileInfo.checksum && batch.postingStatus === "Posted",
              ) ??
              (prototypeDailyReceivedPaymentsRuntime.currentBatchSummary?.fileChecksum === dailyParsed.fileInfo.checksum &&
              prototypeDailyReceivedPaymentsRuntime.currentBatchSummary.postingStatus === "Posted"
                ? prototypeDailyReceivedPaymentsRuntime.currentBatchSummary
                : null);

            setCurrentBatchId("");
            setFileInfo({
              ...dailyParsed.fileInfo,
              uploadTimestamp: selectedAt.toISOString(),
            });
            setRows([]);
            if (duplicateBatch) {
              setDailyResult(null);
              setParserWarnings([]);
              setDuplicateDailyImportNotice({
                batchId: duplicateBatch.batchId,
                fileName: duplicateBatch.fileName,
                postedAt: formatImportReportDateTime(new Date(duplicateBatch.importedAt)),
              });
            } else {
              setDailyResult(dailyParsed);
              setParserWarnings(dailyParsed.warnings);
            }

            const uiUpdateStart = performance.now();
            await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
            uploadTiming.log("UI update", uiUpdateStart);
            return;
          }

          continue;
        }

        if (parserType === "periodic") {
          const parseStart = performance.now();
          const parsed = await parsePeriodicPaymentImport(file);
          uploadTiming.log("CSV parse", parseStart);

          if (parsed.fileInfo.importProfile === periodicPaymentImportProfileName) {
            const nextBatchId = buildImportBatchId();
            setCurrentBatchId(nextBatchId);
            setFileInfo({
              ...parsed.fileInfo,
              uploadTimestamp: selectedAt.toISOString(),
            });
            setRows(parsed.rows);
            setParserWarnings(parsed.warnings);
            const uiUpdateStart = performance.now();
            await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
            uploadTiming.log("UI update", uiUpdateStart);
            return;
          }

          continue;
        }

        const parseStart = performance.now();
        const studentMasterParsed = await parseLegacyFinanceStudentMasterFeeSetupImport(file);
        uploadTiming.log("CSV parse", parseStart);

        if (studentMasterParsed.fileInfo.importProfile === studentMasterImportProfileName) {
          setCurrentBatchId("");
          setFileInfo({
            ...studentMasterParsed.fileInfo,
            uploadTimestamp: selectedAt.toISOString(),
          });
          setRows([]);
          setStudentMasterResult(studentMasterParsed);
          setParserWarnings(studentMasterParsed.warnings);
          const uiUpdateStart = performance.now();
          await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
          uploadTiming.log("UI update", uiUpdateStart);
          return;
        }
      }

      setCurrentBatchId("");
      setFileInfo(null);
      setRows([]);
      setDailyResult(null);
      setStudentMasterResult(null);
      setParserWarnings(["The source file could not be matched to a supported import profile."]);
      const uiUpdateStart = performance.now();
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      uploadTiming.log("UI update", uiUpdateStart);
    } catch {
      setFileInfo(null);
      setRows([]);
      setStudentMasterResult(null);
      setDailyResult(null);
      setParserWarnings(["The source file could not be read. Please upload a supported workbook or CSV file."]);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleDownloadTemplate() {
    const blob = createPeriodicPaymentTemplateBlob();
    downloadBlob(blob, "AMC_Periodic_Payment_Template.xlsx");
  }

  function handleDownloadReconciliationReport() {
    if (!currentBatch) {
      return;
    }

    const blob = createImportReconciliationReportBlob(currentBatch);
    const fileName = buildReconciliationReportFileName(fileInfo?.fileName ?? "AMC_Finance_Import.xlsx");
    downloadBlob(blob, fileName);
  }

  function handleSaveStudentMasterResolution() {
    if (!selectedStudentMasterDuplicateGroup || !studentMasterReview) {
      return;
    }

    const decision = conflictReviewDraft.decision;
    const reason = conflictReviewDraft.reason.trim();
    const reviewer = "AMC Staff / Finance Head";

    if (!decision) {
      setStudentMasterResolutionError("Select a decision before saving.");
      return;
    }

    if (reason.length < 10) {
      setStudentMasterResolutionError("Enter a written reason with at least 10 characters.");
      return;
    }

    const rowA = selectedStudentMasterDuplicateGroup.rows[0] ?? null;
    const rowB = selectedStudentMasterDuplicateGroup.rows[1] ?? rowA;
    const reviewedFieldSelections = buildStudentMasterReviewedFieldSelections(conflictReviewDraft.fieldSelections);

    if (decision === "Merge After Review") {
      if (!rowA || !rowB) {
        setStudentMasterResolutionError("Merge After Review requires at least two source records.");
        return;
      }

      const missingSelections = studentMasterMergeFieldKeys.filter(
        (field) => getStudentMasterMergeFieldValue(rowA, field) !== getStudentMasterMergeFieldValue(rowB, field) && !conflictReviewDraft.fieldSelections[field],
      );

      if (missingSelections.length) {
        setStudentMasterResolutionError("Select a reviewed source for every differing field before saving the merge.");
        return;
      }
    }

    const savedAt = formatImportReportDateTime(new Date());
    const savedResolution: StudentMasterSavedResolution = {
      decision,
      duplicateGroupId: selectedStudentMasterDuplicateGroup.normalizedStudentId,
      originalSourceRecords: getStudentMasterResolvedRowsForGroup(selectedStudentMasterDuplicateGroup),
      reviewedFieldSelections,
      reason,
      reviewedAt: savedAt,
      reviewer,
      sourceRowNumbers: selectedStudentMasterDuplicateGroup.rowNumbers,
      status:
        decision === "Keep Record A" || decision === "Keep Record B" || decision === "Merge After Review"
          ? "Resolved"
          : "Deferred",
    };

    setStudentMasterResolutions((current) => ({
      ...current,
      [selectedStudentMasterDuplicateGroup.normalizedStudentId]: savedResolution,
    }));
    setStudentMasterResolutionNotice(`Resolution recorded for ${selectedStudentMasterDuplicateGroup.normalizedStudentId}.`);
    setStudentMasterResolutionError("");
    const groupId = selectedStudentMasterDuplicateGroup.normalizedStudentId;
    setSelectedStudentMasterGroupId(null);
    setStudentMasterDialogMode("new");
    setStudentMasterResolutionDirty(false);
    setConflictReviewDraft({
      decision: "",
      reason: "",
      fieldSelections: {
        branch: "",
        fullName: "",
        intakeSection: "",
        phone: "",
        program: "",
        studentCategory: "",
      },
    });
    window.requestAnimationFrame(() => {
      studentMasterGroupButtonRefs.current[groupId]?.focus();
    });
  }

  function handleSubmitBatch() {
    if (!currentBatch || currentBatch.reconciliationStatus !== "Ready to Submit") {
      return;
    }

    const submittedAt = formatImportReportDateTime(new Date());
    const submission = buildSubmissionRecord({
      batchId: currentBatch.batchId,
      fileName: currentBatch.fileInfo.fileName,
      importProfile: currentBatch.fileInfo.importProfile,
      recordCount: currentBatch.summary.importableRows,
      submittedAt,
      submittedBy: generatedBy,
      totalAmount: currentBatch.summary.importableTotal,
    });
    const event = buildImportAuditEvent({
      acceptedRowCount: currentBatch.summary.importableRows,
      batchId: currentBatch.batchId,
      checksum: currentBatch.fileInfo.checksum,
      duplicateCount: currentBatch.summary.duplicateRows,
      errorCount: currentBatch.summary.errorRows,
      importProfile: currentBatch.fileInfo.importProfile,
      importTotal: currentBatch.summary.importableTotal,
      originalFileName: currentBatch.fileInfo.fileName,
      sourceRowCount: currentBatch.summary.sourceRows,
      sourceTotal: currentBatch.summary.sourceTotal,
      submissionStatus: "Submitted",
      timestamp: submittedAt,
      uploader: userRole,
      warningCount: currentBatch.summary.warningRows,
    });

    setSubmittedBatch(submission);
    setAuditEvent(event);
  }

  async function handlePostDailyReceivedPaymentsBatch(issueResolutions: DailyIssueResolution[]) {
    if (!dailyResult || prototypeDailyReceivedPaymentsRuntime.posting) {
      throw new Error("The batch is already posting.");
    }

    const postingReadiness = buildDailyPostingReadiness(dailyResult.rows, issueResolutions, dailyResult.summary);
    if (!postingReadiness.ready) {
      throw new Error(postingReadiness.blockingReasons[0] ?? "The batch still contains blocking rows.");
    }

    const batchId = buildImportBatchId();
    const importedAt = formatImportReportDateTime(new Date());

    try {
      return await postLegacyDailyReceivedPaymentsBatchToIndexedDb({
        approvalAuthority: "CEO",
        batchId,
        fileChecksum: dailyResult.fileInfo.checksum,
        fileName: dailyResult.fileInfo.fileName,
        generatedBy,
        importMode: dailyImportMode,
        importedAt,
        issueResolutions,
        parseResult: dailyResult,
        sourceFileName: dailyResult.fileInfo.fileName,
      });
    } catch (error) {
      throw error instanceof Error ? error : new Error("Payments could not be posted. No payment records were saved.");
    }
  }

  async function handlePostStudentMaster() {
    if (!studentMasterReview || !studentMasterDecoratedResult || studentMasterReview.status !== "Ready to Post" || !studentMasterResult) {
      return;
    }

    const batchId = buildStudentMasterPostingBatchId();
    const postedAt = formatImportReportDateTime(new Date());
    try {
      const outcome = await postPrototypeStudentMasterBatchToIndexedDb(
        {
          batchId,
          fileName: studentMasterDecoratedResult.fileInfo.fileName,
          importedAt: postedAt,
          rows: studentMasterDecoratedResult.rows,
          resolutions: studentMasterResolutions,
        },
        {
          onProgress: ({ processed, step, total }) => {
            setStudentMasterPostingNotice(`${step}: ${formatCount(processed)} of ${formatCount(total)}.`);
          },
        },
      );

      setStudentMasterPostingSummary({
        batchId,
        createdCount: outcome.createdCount,
        existingCount: studentMasterDecoratedResult.rows.filter((row) => row.duplicateInPrototypeDataset).length,
        fileName: outcome.fileName,
        postedAt: outcome.postedAt,
        recordCount: outcome.recordCount,
      });
      setStudentMasterPostingNotice(
        outcome.createdCount
          ? `Student Master posted successfully. ${formatCount(outcome.createdCount)} canonical student record${outcome.createdCount === 1 ? "" : "s"} were created.`
          : "Student Master posted successfully. No new student records were created because all rows already exist.",
      );
      setStudentMasterWarningsAcknowledged(false);
      setStudentMasterDuplicateHandlingAcknowledged(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The browser could not store the complete prototype dataset. No records were posted.";
      setStudentMasterPostingNotice(message);
    }
  }

  function requestCloseStudentMasterResolutionDialog() {
    if (!selectedStudentMasterDuplicateGroup) {
      return;
    }

    if (!selectedStudentMasterIsDirty) {
      const groupId = selectedStudentMasterDuplicateGroup.normalizedStudentId;
      setSelectedStudentMasterGroupId(null);
      setStudentMasterDialogMode("new");
      setStudentMasterResolutionError("");
      setStudentMasterResolutionDiscardOpen(false);
      window.requestAnimationFrame(() => {
        studentMasterGroupButtonRefs.current[groupId]?.focus();
      });
      return;
    }

    setStudentMasterResolutionDiscardOpen(true);
  }

  function discardStudentMasterResolutionDialog() {
    const groupId = selectedStudentMasterDuplicateGroup?.normalizedStudentId ?? null;
    setStudentMasterResolutionDiscardOpen(false);
    setSelectedStudentMasterGroupId(null);
    setStudentMasterDialogMode("new");
    setStudentMasterResolutionError("");
    setStudentMasterResolutionDirty(false);
    setConflictReviewDraft({
      decision: "",
      reason: "",
      fieldSelections: {
        branch: "",
        fullName: "",
        intakeSection: "",
        phone: "",
        program: "",
        studentCategory: "",
      },
    });
    if (groupId) {
      window.requestAnimationFrame(() => {
        studentMasterGroupButtonRefs.current[groupId]?.focus();
      });
    }
  }

  function keepEditingStudentMasterResolutionDialog() {
    setStudentMasterResolutionDiscardOpen(false);
  }

  function renderStudentMasterDuplicateGroupCard(group: StudentMasterDuplicateGroupDetail) {
    const statusLabel = getStudentMasterResolutionStatusLabel(group.resolutionStatus);
    const savedResolution = group.resolution ?? null;

    return (
      <div key={`${group.normalizedStudentId}-${group.displayClassification}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-950">{group.normalizedStudentId}</p>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                {formatStudentMasterDuplicateGroupLabel(group.displayClassification)}
              </span>
              {group.rows.some((row) => row.duplicateInPrototypeDataset) ? (
                <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
                  Existing Student
                </span>
              ) : null}
              <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                statusLabel === "Resolved"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : statusLabel === "Deferred"
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-700"
              }`}>
                {statusLabel}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Rows {group.rowNumbers.join(", ")}</p>
            {savedResolution ? (
              <div className="mt-3 space-y-1 text-sm text-slate-700">
                <p><span className="font-semibold text-slate-950">Decision:</span> {savedResolution.decision}</p>
                <p><span className="font-semibold text-slate-950">Reviewer:</span> {savedResolution.reviewer}</p>
                <p><span className="font-semibold text-slate-950">Reviewed time:</span> {savedResolution.reviewedAt}</p>
                {savedResolution.reviewedFieldSelections.length ? (
                  <p>
                    <span className="font-semibold text-slate-950">Reviewed fields:</span>{" "}
                    {savedResolution.reviewedFieldSelections
                      .map((selection) => `${selection.field} → ${selection.source}`)
                      .join(", ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {savedResolution ? (
              <>
              <button
                type="button"
                ref={(node) => {
                  studentMasterGroupButtonRefs.current[group.normalizedStudentId] = node;
                }}
                onClick={() => openStudentMasterResolutionDialog(group.normalizedStudentId, "view")}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                View Resolution
              </button>
                <button
                  type="button"
                  onClick={() => openStudentMasterResolutionDialog(group.normalizedStudentId, "edit")}
                  className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Edit Resolution
                </button>
              </>
            ) : (
              <button
                type="button"
                ref={(node) => {
                  studentMasterGroupButtonRefs.current[group.normalizedStudentId] = node;
                }}
                onClick={() => openStudentMasterResolutionDialog(group.normalizedStudentId, "edit")}
                className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Review Resolution
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const canSubmit = Boolean(currentBatch && currentBatch.reconciliationStatus === "Ready to Submit");
  const canDownloadReconciliationReport = Boolean(currentBatch);
  const canShowWarningAcknowledgment = warningSummary.length === 0 || warningSummaryReviewed;
  const canShowSubmissionControls = Boolean(currentBatch && reconciliationReady && (warningSummary.length === 0 || warningsAcknowledged));

  return (
    <div className="space-y-6">
      <FileUpload
        fileInfo={fileInfo}
        isProcessing={isProcessing}
        maxFileSizeLabel={maxFileSizeLabel}
        statusLabel={workflowState.status}
        statusTone={
          workflowState.status.toLowerCase().startsWith("ready")
            ? "emerald"
            : workflowState.status === "Conflict Resolution Required" || workflowState.status === "Review Required"
              ? "amber"
              : workflowState.status === "Import blocked"
                ? "rose"
                : "slate"
        }
        pendingFileInfo={pendingFileInfo}
        onDownloadTemplate={handleDownloadTemplate}
        onFileSelected={handleFileSelected}
        onRemoveFile={resetState}
      />

      {hasProcessedFile ? (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Selected File Information
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">Workbook details and detected profile</h3>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Selected file</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.fileName}</p>
                <p className="mt-1 text-sm text-slate-500">{fileInfo ? formatFileSize(fileInfo.fileSize) : "-"}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Detected workbook type</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.detectedFormat}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Import profile</p>
                <p className="mt-1 font-semibold text-slate-950">{fileInfo?.importProfile}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Parsing status</p>
                <p className="mt-1 font-semibold text-slate-950">{workflowState.status}</p>
              </div>
            </div>
          </section>

          {isPeriodicImport ? (
            <>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700" role="status" aria-live="polite">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <p className="font-semibold text-slate-950">{workflowState.status}</p>
                  <p className="text-slate-600">
                    {hasSelectedFile ? "Upload step complete. Validation and review sections remain hidden until processing finishes." : "Upload an approved source file to begin validation."}
                  </p>
                </div>
              </div>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(["Upload", "Validate", "Review", "Reconcile", "Submit"] as WorkflowStep[]).map((step, index) => {
                    const isActive = workflowState.step === step;
                    const isComplete = hasProcessedPeriodicFile && index < (["Upload", "Validate", "Review", "Reconcile", "Submit"] as WorkflowStep[]).indexOf(workflowState.step);

                    return (
                      <div
                        key={step}
                        className={`rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                          isActive
                            ? "border-amber-300 bg-amber-50 text-amber-900"
                            : isComplete
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        <span className="block text-base">{`${index + 1}. ${step}`}</span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <ImportSummary
                  blockingReasons={blockingReasons}
                  reconciliationStatus={reconciliationStatus}
                  summary={summary}
                  warningsAcknowledged={warningsAcknowledged}
                />

                <div className="mt-5 border-t border-slate-200 pt-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-3xl">
                      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Warning Summary</p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-950">Review the warning groups before reconciliation</h3>
                      {fileInfo?.importProfile === periodicPaymentImportProfileName ? (
                        <p className="mt-2 text-sm text-slate-600">
                          Pending is an expected source status for this periodic payment profile and remains unchanged.
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWarningsReviewed(true);
                        setSelectedWarningCategory(null);
                        setPreviewFilter("Warnings");
                      }}
                      className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Review all warnings
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3">
                    {warningSummary.length ? (
                      warningSummary.map((item) => (
                        <div
                          key={item.code}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                        >
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                            <div className="max-w-2xl">
                              <p className="text-sm font-semibold text-slate-950">{item.label}</p>
                              <p className="mt-1 text-sm text-slate-600">{item.description}</p>
                              <p className="mt-2 text-xs uppercase tracking-[0.22em] text-slate-500">
                                {formatCount(item.rowCount)} row{item.rowCount === 1 ? "" : "s"}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setWarningsReviewed(true);
                                setSelectedWarningCategory(item.code);
                                setPreviewFilter("Warnings");
                              }}
                              className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                            >
                              View affected rows
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                        No warnings were detected.
                      </div>
                    )}
                  </div>

                  <label
                    className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                      canShowWarningAcknowledgment
                        ? "border-slate-200 bg-slate-50 text-slate-700"
                        : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={warningsAcknowledged}
                      disabled={!canShowWarningAcknowledgment}
                      onChange={(event) => {
                        setWarningsAcknowledged(event.target.checked);
                        if (event.target.checked) {
                          setReconciliationConfirmed(false);
                        }
                      }}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-950 focus-visible:ring-2 focus-visible:ring-amber-300/70 disabled:cursor-not-allowed"
                    />
                    <span>I reviewed the warnings and confirm that these rows may proceed to reconciliation.</span>
                  </label>

                  <div className="mt-5 border-t border-slate-200 pt-5">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Validation Notes</p>
                        <h3 className="mt-2 text-xl font-semibold text-slate-950">Parser warnings and blocking notes</h3>
                      </div>
                      <span className="text-sm text-slate-500">
                        {formatCount(validationNotes.length)} note{validationNotes.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3">
                      {validationNotes.length ? (
                        validationNotes.map((note) => (
                          <div key={note} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                            {note}
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                          No validation notes yet.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Column Mapping</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Detected workbook mapping</h3>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <ul className="space-y-2 text-sm text-slate-700">
                    {fileInfo?.headerMapping
                      ? getPeriodicPaymentImportTemplateHeaders().map((column) => (
                          <li key={column} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
                            <span className="font-medium text-slate-900">{column}</span>
                            <span className="text-slate-600">{fileInfo.headerMapping?.[column] ?? "Unmapped"}</span>
                          </li>
                        ))
                      : ["Waiting for a matching workbook."].map((note) => (
                          <li key={note} className="rounded-xl bg-white px-4 py-3 shadow-sm">
                            {note}
                          </li>
                        ))}
                  </ul>
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Preview</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Complete source row preview</h3>
                  </div>
                </div>

                <div className="mt-5">
                  <ImportPreviewTable
                    filter={previewFilter}
                    onFilterChange={setPreviewFilter}
                    onSelectRow={(row) => {
                      setWarningsReviewed(true);
                      setSelectedRow(row);
                    }}
                    onClearWarningCategory={() => setSelectedWarningCategory(null)}
                    warningCategory={selectedWarningCategory}
                    warningLabel={selectedWarningLabel}
                    rows={rows}
                  />
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Reconciliation</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Batch totals and submission readiness</h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadReconciliationReport}
                    disabled={!canDownloadReconciliationReport}
                    className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    Download Reconciliation Report
                  </button>
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-xs uppercase tracking-[0.22em] text-amber-700">Source total</p>
                      <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.sourceTotal)}</p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs uppercase tracking-[0.22em] text-emerald-700">Importable total</p>
                      <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.importableTotal)}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
                      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Difference</p>
                      <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(summary.difference)}</p>
                    </div>
                  </div>

                  <div className={`rounded-2xl border p-4 ${reconciliationReady ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
                    {reconciliationReady ? (
                      <div className="space-y-3 text-sm text-slate-700">
                        <p className="text-sm font-semibold text-emerald-900">Result: Reconciled</p>
                        <p>Row reconciliation: {formatCount(summary.importableRows)} of {formatCount(summary.sourceRows)}</p>
                        <p>Amount reconciliation: {formatBirr(summary.importableTotal)} of {formatBirr(summary.sourceTotal)}</p>
                        <p>Difference: {formatBirr(summary.difference)}</p>
                      </div>
                    ) : (
                      <div className="space-y-3 text-sm text-slate-700">
                        <p className="font-semibold text-slate-950">Reconciliation status</p>
                        <p>Review warnings and confirm the totals before submission becomes available.</p>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Submit Import Batch</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Atomic batch submission</h3>
                  </div>
                  <span className="text-sm text-slate-500">
                    {currentBatch ? `${formatCount(currentBatch.summary.importableRows)} accepted rows` : "No batch loaded"}
                  </span>
                </div>

                {canShowSubmissionControls ? (
                  submittedBatch ? (
                    <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-sm font-semibold text-emerald-900">Submission recorded</p>
                      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Batch ID</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.batchId}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Filename</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.fileName}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Import profile</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.importProfile}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Status</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{submittedBatch.status}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Record count</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{formatCount(submittedBatch.recordCount)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Total amount</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{formatBirr(submittedBatch.totalAmount)}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs uppercase tracking-[0.2em] text-emerald-700">Submitted by / time</dt>
                          <dd className="mt-1 font-semibold text-slate-950">
                            {submittedBatch.submittedBy} | {submittedBatch.submittedAt}
                          </dd>
                        </div>
                      </dl>
                      {auditEvent ? (
                        <p className="mt-4 text-sm text-emerald-900">
                          Prototype audit event prepared for later audit logging.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                      <p className="font-medium text-slate-950">Complete validation and reconciliation before submission.</p>
                      <label className="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={reconciliationConfirmed}
                          onChange={(event) => setReconciliationConfirmed(event.target.checked)}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-950 focus-visible:ring-2 focus-visible:ring-amber-300/70"
                        />
                        <span>I confirm that the source row count and monetary totals reconcile.</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleSubmitBatch}
                        disabled={!canSubmit}
                        className="mt-4 inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                      >
                        Submit Import Batch
                      </button>
                    </div>
                  )
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                    Complete validation and reconciliation before submission.
                  </div>
                )}
              </section>
            </>
          ) : isStudentMasterImport && studentMasterResult ? (
            <>
              <div
                className={`rounded-2xl border px-4 py-3 text-sm ${
                  studentMasterDisplayStatusTone === "emerald"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : studentMasterDisplayStatusTone === "amber"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-slate-200 bg-slate-50 text-slate-800"
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                  <p className="font-semibold">{studentMasterDisplayStatus}</p>
                  <p
                    className={
                      studentMasterDisplayStatusTone === "emerald"
                        ? "text-emerald-800"
                        : studentMasterDisplayStatusTone === "amber"
                          ? "text-amber-800"
                          : "text-slate-600"
                    }
                  >
                    The official Student Master / Fee Setup profile was recognized. Periodic payment reconciliation sections stay hidden for this file.
                  </p>
                </div>
              </div>

              {studentMasterResolutionNotice ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status" aria-live="polite">
                  {studentMasterResolutionNotice}
                </div>
              ) : null}

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Student Master Summary</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Identity and fee-setup import results</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                        studentMasterDisplayStatusTone === "emerald"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {studentMasterDisplayStatus}
                    </span>
                    <span>{formatCount(studentMasterResult.summary.sourceRows)} source rows</span>
                    <span>Workflow step: {studentMasterPostingSummary ? workflowState.step : studentMasterReview?.statusStep ?? workflowState.step}</span>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <ImportMetric label="Source Rows" value={formatCount(studentMasterResult.summary.sourceRows)} />
                  <ImportMetric label="Processed Rows" value={formatCount(studentMasterResult.summary.processedRows)} />
                  <ImportMetric label="Candidate Student Records" value={formatCount(studentMasterResult.summary.uniqueNormalizedStudentIds)} />
                  <ImportMetric label="Ready to Create" value={formatCount(studentMasterReview?.readyToCreateRows ?? 0)} />
                  <ImportMetric label="Unresolved Blocking Identity Conflicts" value={formatCount(studentMasterReview?.requiresIdentityResolutionRows ?? 0)} />
                  <ImportMetric label="Resolved Identity Conflicts" value={formatCount(studentMasterReview?.resolvedIdentityConflictGroups.length ?? 0)} />
                  <ImportMetric label="Deferred Conflicts" value={formatCount(studentMasterReview?.deferredConflictGroups.length ?? 0)} />
                  <ImportMetric label="Requires Enrollment Review" value={formatCount(studentMasterReview?.requiresEnrollmentReviewRows ?? 0)} />
                  <ImportMetric label="Duplicate Rows Not Recreated" value={formatCount(studentMasterReview?.duplicateRowsNotRecreated ?? 0)} />
                  <ImportMetric label="Rows Inside Duplicate-ID Groups" value={formatCount(studentMasterReview?.rowsInsideDuplicateIdGroups ?? 0)} />
                  <ImportMetric label="Duplicate Groups Reviewed" value={formatCount(studentMasterReview?.duplicateGroupsReviewed ?? 0)} />
                  <ImportMetric label="Unique Raw IDs" value={formatCount(studentMasterResult.summary.uniqueRawStudentIds)} />
                  <ImportMetric label="Unique Normalized IDs" value={formatCount(studentMasterResult.summary.uniqueNormalizedStudentIds)} />
                  <ImportMetric label="Duplicate-ID Groups" value={formatCount(studentMasterResult.summary.duplicateNormalizedIdGroups)} />
                  <ImportMetric label="Blocking Identity Conflict Groups" value={formatCount(studentMasterReview?.blockingIdentityConflictGroups.length ?? 0)} />
                  <ImportMetric label="Enrollment/Program Conflict Groups" value={formatCount(studentMasterReview?.enrollmentConflictGroups.length ?? 0)} />
                  <ImportMetric label="Exact Duplicate Groups" value={formatCount(studentMasterReview?.exactDuplicateGroups.length ?? 0)} />
                  <ImportMetric label="Formatting-Only Duplicate Groups" value={formatCount(studentMasterReview?.formattingOnlyDuplicateGroups.length ?? 0)} />
                  <ImportMetric label="Rows With At Least One Warning" value={formatCount(studentMasterReview?.rowsWithAtLeastOneWarning ?? 0)} />
                  <ImportMetric label="Total Warning Messages" value={formatCount(studentMasterReview?.totalWarningMessages ?? 0)} />
                  <ImportMetric label="Missing IDs" value={formatCount(studentMasterResult.summary.missingIds)} />
                  <ImportMetric label="Silently Skipped" value={formatCount(studentMasterResult.summary.sourceSkippedRows)} />
                </div>
              </section>

              <div className="grid gap-4 xl:grid-cols-2">
                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Branch and fee-category review</p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-950">Raw values preserved for mapping review</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBranchMappingReviewOpen(true)}
                      className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Configure Branch Mapping
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <ImportMetric label="Mapped Branch" value={formatCount(studentMasterReview?.branchCounts.mapped ?? 0)} tone="bg-emerald-50" />
                      <ImportMetric label="Legacy Branch Requires Mapping" value={formatCount(studentMasterReview?.branchCounts.legacyMapping ?? 0)} tone="bg-amber-50" />
                      <ImportMetric label="Missing or Unassigned Branch" value={formatCount(studentMasterReview?.branchCounts.missingOrUnassigned ?? 0)} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <ImportMetric label="Legacy Phone Value 9" value={formatCount(studentMasterReview?.phoneCounts.phone9 ?? 0)} />
                      <ImportMetric label="Legacy Phone Value 4825" value={formatCount(studentMasterReview?.phoneCounts.phone4825 ?? 0)} />
                      <ImportMetric label="Legacy Phone Value 999" value={formatCount(studentMasterReview?.phoneCounts.phone999 ?? 0)} />
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Fee category review</p>
                      <div className="mt-3 grid gap-2 text-sm text-slate-700">
                        <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                          <span>Legacy Student Fee Category rows</span>
                          <span className="font-semibold text-slate-950">{formatCount(studentMasterResult.rows.filter((row) => row.raw.studentCategory.trim().length > 0).length)}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                          <span>Fee Category Mapping Required</span>
                          <span className="font-semibold text-slate-950">{formatCount(studentMasterResult.rows.filter((row) => row.raw.studentCategory.trim().length > 0).length)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Warning categories</p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-950">Review categories by affected rows</h3>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3">
                    {studentMasterReview?.warningCategories.map((item) => (
                      <div key={item.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-slate-950">{item.label}</p>
                            <p className="mt-1 text-sm text-slate-600">{item.note}</p>
                          </div>
                          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                            {formatCount(item.count)} row{item.count === 1 ? "" : "s"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Duplicate Student ID groups</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Compare records before resolving conflicts</h3>
                  </div>
                  <span className="text-sm text-slate-500">
                    {formatCount(studentMasterReview?.rowsInsideDuplicateIdGroups ?? 0)} rows inside {formatCount(studentMasterResult.summary.duplicateNormalizedIdGroups)} duplicate-ID groups
                  </span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <ImportMetric label="Blocking Identity Conflict Groups" value={formatCount(studentMasterReview?.blockingIdentityConflictGroups.length ?? 0)} />
                  <ImportMetric label="Identity Conflict Rows" value={formatCount(studentMasterReview?.requiresIdentityResolutionRows ?? 0)} />
                  <ImportMetric label="Enrollment/Program Conflict Groups" value={formatCount(studentMasterReview?.enrollmentConflictGroups.length ?? 0)} />
                  <ImportMetric label="Enrollment Conflict Rows" value={formatCount(studentMasterReview?.requiresEnrollmentReviewRows ?? 0)} />
                  <ImportMetric label="Exact Duplicate Groups" value={formatCount(studentMasterReview?.exactDuplicateGroups.length ?? 0)} />
                  <ImportMetric label="Exact Duplicate Rows" value={formatCount(studentMasterReview?.exactDuplicateGroups.reduce((total, group) => total + group.rowCount, 0) ?? 0)} />
                  <ImportMetric label="Formatting-Only Duplicate Groups" value={formatCount(studentMasterReview?.formattingOnlyDuplicateGroups.length ?? 0)} />
                  <ImportMetric label="Formatting-Only Duplicate Rows" value={formatCount(studentMasterReview?.formattingOnlyDuplicateGroups.reduce((total, group) => total + group.rowCount, 0) ?? 0)} />
                </div>

                <div className="mt-5 grid gap-3">
                  {studentMasterReview?.duplicateGroupDetails.length ? (
                    <>
                      <div className="space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Resolved</p>
                        {studentMasterReview.duplicateGroupDetails.filter((group) => group.resolutionStatus === "Resolved").length ? (
                          studentMasterReview.duplicateGroupDetails
                            .filter((group) => group.resolutionStatus === "Resolved")
                            .map((group) => renderStudentMasterDuplicateGroupCard(group))
                        ) : (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">No resolved groups yet.</div>
                        )}
                      </div>
                      <div className="space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Deferred</p>
                        {studentMasterReview.duplicateGroupDetails.filter((group) => group.resolutionStatus === "Deferred").length ? (
                          studentMasterReview.duplicateGroupDetails
                            .filter((group) => group.resolutionStatus === "Deferred")
                            .map((group) => renderStudentMasterDuplicateGroupCard(group))
                        ) : (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">No deferred groups yet.</div>
                        )}
                      </div>
                      <div className="space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Unresolved</p>
                        {studentMasterReview.duplicateGroupDetails.filter((group) => group.resolutionStatus === "Unresolved").length ? (
                          studentMasterReview.duplicateGroupDetails
                            .filter((group) => group.resolutionStatus === "Unresolved")
                            .map((group) => renderStudentMasterDuplicateGroupCard(group))
                        ) : (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">No unresolved groups remain.</div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      No duplicate Student ID groups were detected.
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Student Master Posting</p>
                    <h3 className="mt-2 text-xl font-semibold text-slate-950">Final posting summary</h3>
                  </div>
                  <span className="text-sm text-slate-500">{studentMasterDisplayStatus}</span>
                </div>

                <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ImportMetric label="Ready to Post" value={formatCount(studentMasterReview?.readyToCreateRows ?? 0)} tone="bg-emerald-50" />
                    <ImportMetric label="Existing Students" value={formatCount(studentMasterReview?.existingPrototypeStudents ?? 0)} tone="bg-sky-50" />
                    <ImportMetric label="Blocking Conflicts Resolved" value={formatCount(studentMasterReview?.resolvedIdentityConflictGroups.length ?? 0)} />
                    <ImportMetric label="Warnings Detected" value={formatCount(studentMasterReview?.rowsWithAtLeastOneWarning ?? 0)} tone="bg-amber-50" />
                    <ImportMetric label="Duplicate Groups Reviewed" value={formatCount(studentMasterReview?.duplicateGroupsReviewed ?? 0)} />
                    <ImportMetric label="Rows Requiring Review" value={formatCount(studentMasterReview?.unresolvedBlockingIdentityConflictGroups.length ?? 0)} tone="bg-rose-50" />
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-950">Posting controls</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {studentMasterDisplayStatus === "Ready to Post"
                        ? "All blocking conflicts are resolved. Acknowledge warnings and duplicate handling before posting."
                        : "Resolve conflicts and review duplicate groups before posting becomes available."}
                    </p>

                    <div className="mt-4 space-y-3">
                      {studentMasterReview?.rowsWithAtLeastOneWarning ? (
                        <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={studentMasterWarningsAcknowledged}
                            disabled={Boolean(studentMasterPostingSummary) || prototypeStudentMasterRuntime.posting}
                            onChange={(event) => setStudentMasterWarningsAcknowledged(event.target.checked)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-950 focus-visible:ring-2 focus-visible:ring-amber-300/70"
                          />
                          <span>I acknowledge the warnings in this Student Master batch.</span>
                        </label>
                      ) : (
                        <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-3 text-sm text-slate-600">
                          No warnings require acknowledgement.
                        </p>
                      )}

                      {studentMasterReview?.duplicateGroupDetails.length ? (
                        <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={studentMasterDuplicateHandlingAcknowledged}
                            disabled={Boolean(studentMasterPostingSummary) || prototypeStudentMasterRuntime.posting}
                            onChange={(event) => setStudentMasterDuplicateHandlingAcknowledged(event.target.checked)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-950 focus-visible:ring-2 focus-visible:ring-amber-300/70"
                          />
                          <span>I acknowledge the duplicate handling recorded for this batch.</span>
                        </label>
                      ) : (
                        <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-3 text-sm text-slate-600">
                          No duplicate groups require acknowledgement.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handlePostStudentMaster}
                      disabled={Boolean(studentMasterPostingSummary) || prototypeStudentMasterRuntime.posting || studentMasterReview?.status !== "Ready to Post"}
                      className="mt-5 inline-flex w-full items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Post Student Master
                    </button>

                    {studentMasterPostingNotice ? (
                      <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status" aria-live="polite">
                        {studentMasterPostingNotice}
                      </div>
                    ) : null}

                    {studentMasterPostingSummary ? (
                      <dl className="mt-4 grid gap-3 text-sm">
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Posted batch</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{studentMasterPostingSummary.batchId}</dd>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Posted records</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{formatCount(studentMasterPostingSummary.recordCount)}</dd>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Existing records skipped</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{formatCount(studentMasterPostingSummary.existingCount)}</dd>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Posted at</dt>
                          <dd className="mt-1 font-semibold text-slate-950">{studentMasterPostingSummary.postedAt}</dd>
                        </div>
                      </dl>
                    ) : null}
                  </div>
                </div>
              </section>
            </>
          ) : isDailyImport && dailyResult ? (
            <>
              <DailyReceivedPaymentsSection
                key={dailyResult.fileInfo.checksum}
                onPostBatch={handlePostDailyReceivedPaymentsBatch}
                onRemoveFile={resetState}
                posting={prototypeDailyReceivedPaymentsRuntime.posting}
                result={dailyResult}
              />
            </>
          ) : isDailyImport && duplicateDailyImportNotice ? (
            <section
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              aria-label="Existing posted payment batch"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-3xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.32em] text-emerald-700">Posted Payment History</p>
                  <h3 className="mt-2 text-2xl font-semibold text-slate-950">This payment report has already been imported.</h3>
                  <p className="mt-2 text-sm text-slate-600">
                    Batch {duplicateDailyImportNotice.batchId} was posted on {duplicateDailyImportNotice.postedAt} from{" "}
                    {duplicateDailyImportNotice.fileName}. Use the posted batch history below to review the committed records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => document.getElementById("daily-payment-history")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  View Existing Batch
                </button>
              </div>
            </section>
          ) : null}
          {dailyPostedBatches.length ? (
            <section
              id="daily-payment-history"
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              aria-labelledby="daily-payment-history-heading"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Payment History</p>
                  <h3 id="daily-payment-history-heading" className="mt-2 text-xl font-semibold text-slate-950">
                    Posted Payments
                  </h3>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                  {formatCount(dailyPostedBatches.length)} batch{dailyPostedBatches.length === 1 ? "" : "es"} posted
                </div>
              </div>

              <div className="mt-5 grid gap-3">
                {dailyPostedBatches.slice(0, 6).map((batch) => (
                  <article key={batch.batchId} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Batch ID</p>
                        <p className="mt-1 break-all font-semibold text-slate-950">{batch.batchId}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Source File</p>
                        <p className="mt-1 font-semibold text-slate-950">{batch.fileName}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Posted By</p>
                        <p className="mt-1 font-semibold text-slate-950">{batch.generatedBy}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Posted Time</p>
                        <p className="mt-1 font-semibold text-slate-950">{formatImportReportDateTime(new Date(batch.importedAt))}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Transaction Count</p>
                        <p className="mt-1 font-semibold text-slate-950">{formatCount(batch.paymentCount)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Amount</p>
                        <p className="mt-1 font-semibold text-slate-950">{formatBirr(batch.totalAmount)}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Status</p>
                        <p className="mt-1 font-semibold text-emerald-700">{batch.postingStatus}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Imported At</p>
                        <p className="mt-1 font-semibold text-slate-950">{formatImportReportDateTime(new Date(batch.importedAt))}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {branchMappingReviewOpen && studentMasterReview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="presentation"
          onClick={() => setBranchMappingReviewOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Configure branch mapping"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Branch Mapping</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">Configure Branch Mapping</h3>
                <p className="mt-1 text-sm text-slate-500">Preserve each raw branch value exactly as uploaded.</p>
              </div>
              <button
                type="button"
                onClick={() => setBranchMappingReviewOpen(false)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <ImportMetric label="Mapped Branch" value={formatCount(studentMasterReview.branchCounts.mapped)} tone="bg-emerald-50" />
              <ImportMetric label="Legacy Branch Requires Mapping" value={formatCount(studentMasterReview.branchCounts.legacyMapping)} tone="bg-amber-50" />
              <ImportMetric label="Missing or Unassigned Branch" value={formatCount(studentMasterReview.branchCounts.missingOrUnassigned)} />
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-950">Prototype guidance</p>
              <p className="mt-2">Legacy branch values remain preserved until a reviewer confirms the mapping.</p>
            </div>
          </div>
        </div>
      ) : null}

      {selectedStudentMasterDuplicateGroup ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="presentation"
          onClick={requestCloseStudentMasterResolutionDialog}
        >
          <div
            className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={`Compare records for ${selectedStudentMasterDuplicateGroup.normalizedStudentId}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Duplicate Group Comparison</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">{selectedStudentMasterDuplicateGroup.normalizedStudentId}</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {formatStudentMasterDuplicateGroupLabel(selectedStudentMasterDuplicateGroup.displayClassification)} | {formatCount(selectedStudentMasterDuplicateGroup.rowCount)} row{selectedStudentMasterDuplicateGroup.rowCount === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={requestCloseStudentMasterResolutionDialog}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Conflict resolution workflow</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {studentMasterDialogMode === "view"
                      ? "Viewing a saved prototype resolution."
                      : "Choose one decision and add a written reason before saving."}
                  </p>
                </div>
                <p className="text-xs text-slate-500">{getStudentMasterResolutionReviewTimestampLabel()}</p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {([
                  "Keep Record A",
                  "Keep Record B",
                  "Merge After Review",
                  "Mark as Separate IDs Required",
                  "Defer Resolution",
                ] as StudentMasterResolutionDecision[]).map((decision) => (
                  <button
                    key={decision}
                    type="button"
                    aria-pressed={conflictReviewDraft.decision === decision}
                    disabled={studentMasterDialogMode === "view"}
                    onClick={() => {
                      if (studentMasterDialogMode === "view") {
                        return;
                      }

                      setConflictReviewDraft((current) => ({ ...current, decision }));
                      setStudentMasterResolutionDirty(true);
                    }}
                    className={`inline-flex items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                      conflictReviewDraft.decision === decision
                        ? "border-amber-300 bg-white text-amber-900 shadow-sm"
                      : "border-amber-200 bg-white text-amber-800 hover:bg-amber-50"
                    } ${studentMasterDialogMode === "view" ? "cursor-default opacity-90" : ""}`}
                  >
                    {decision === "Mark as Separate IDs Required" ? "Separate IDs Required" : decision}
                  </button>
                ))}
              </div>

              {conflictReviewDraft.decision === "Merge After Review" ? (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-950">Reviewed field selections</p>
                  <p className="mt-1 text-sm text-slate-600">
                    Choose which record supplies each differing field before saving the merge.
                  </p>

                  {selectedStudentMasterMergeFields.length && selectedStudentMasterMergeRowA && selectedStudentMasterMergeRowB ? (
                    <div className="mt-4 grid gap-4">
                      {selectedStudentMasterMergeFields.map((field) => {
                        const selectedSource = conflictReviewDraft.fieldSelections[field];
                        const valueA = getStudentMasterMergeFieldValue(selectedStudentMasterMergeRowA, field);
                        const valueB = getStudentMasterMergeFieldValue(selectedStudentMasterMergeRowB, field);

                        return (
                          <div key={field} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                              <div>
                                <p className="text-sm font-semibold text-slate-950">{getStudentMasterMergeFieldLabel(field)}</p>
                                <p className="mt-1 text-sm text-slate-600">Record A: {valueA}</p>
                                <p className="text-sm text-slate-600">Record B: {valueB}</p>
                              </div>
                              <span className="text-xs uppercase tracking-[0.2em] text-slate-500">
                                {selectedSource ? `Selected: ${selectedSource}` : "Select a source"}
                              </span>
                            </div>

                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              {(["Record A", "Record B"] as const).map((source) => (
                                <button
                                  key={source}
                                  type="button"
                                  disabled={studentMasterDialogMode === "view"}
                                  aria-pressed={selectedSource === source}
                                  onClick={() => {
                                    if (studentMasterDialogMode === "view") {
                                      return;
                                    }

                                    setConflictReviewDraft((current) => ({
                                      ...current,
                                      fieldSelections: {
                                        ...current.fieldSelections,
                                        [field]: source,
                                      },
                                    }));
                                    setStudentMasterResolutionDirty(true);
                                  }}
                                  className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                                    selectedSource === source
                                      ? "border-amber-300 bg-white text-amber-900 shadow-sm"
                                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                  } ${studentMasterDialogMode === "view" ? "cursor-default opacity-90" : ""}`}
                                >
                                  {source}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      No field differences were detected between Record A and Record B.
                    </p>
                  )}
                </div>
              ) : null}

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Decision Selected</span>
                  <input
                    type="text"
                    value={conflictReviewDraft.decision === "Mark as Separate IDs Required" ? "Separate IDs Required" : conflictReviewDraft.decision}
                    readOnly
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Reviewer identity</span>
                  <input
                    type="text"
                    value="AMC Staff / Finance Head"
                    readOnly
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900"
                  />
                </label>
                <label className="block lg:col-span-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Written reason</span>
                  <textarea
                    value={conflictReviewDraft.reason}
                    onChange={(event) => {
                      if (studentMasterDialogMode === "view") {
                        return;
                      }

                      setConflictReviewDraft((current) => ({ ...current, reason: event.target.value }));
                      setStudentMasterResolutionDirty(true);
                      setStudentMasterResolutionError("");
                    }}
                    placeholder="Explain why this resolution was selected."
                    rows={4}
                    readOnly={studentMasterDialogMode === "view"}
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 read-only:bg-slate-50"
                  />
                  {studentMasterResolutionError ? (
                    <p className="mt-2 text-sm text-rose-700">{studentMasterResolutionError}</p>
                  ) : studentMasterDialogMode !== "view" && conflictReviewDraft.reason.trim().length > 0 && conflictReviewDraft.reason.trim().length < 10 ? (
                    <p className="mt-2 text-sm text-rose-700">Enter at least 10 characters after trimming spaces.</p>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">
                      {studentMasterDialogMode === "view"
                        ? "This saved reason is read-only in view mode."
                        : "Reason must be at least 10 characters after trimming spaces."}
                    </p>
                  )}
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  {selectedStudentMasterResolution
                    ? `Saved review time: ${selectedStudentMasterResolution.reviewedAt}`
                    : "Timestamp will be recorded when this decision is saved."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={requestCloseStudentMasterResolutionDialog}
                    className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    Close
                  </button>
                  {studentMasterDialogMode === "view" ? (
                    <button
                      type="button"
                      onClick={() => setStudentMasterDialogMode("edit")}
                      className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Edit Resolution
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        !conflictReviewDraft.decision ||
                        conflictReviewDraft.reason.trim().length < 10
                      }
                      onClick={handleSaveStudentMasterResolution}
                      className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Record Prototype Decision
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {selectedStudentMasterDuplicateGroup.rows.map((row) => (
                <div key={row.sourceRowNumber} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-950">Source Row {row.sourceRowNumber}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.2em] text-slate-500">{row.sheetName}</p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                      {row.matchResult}
                    </span>
                  </div>

                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    <RowDetailValue label="Raw Student ID" value={row.raw.studentId || "-"} />
                    <RowDetailValue label="Normalized Student ID" value={row.normalized.studentId || "-"} />
                    <RowDetailValue label="Raw Full Name" value={row.raw.fullName || "-"} />
                    <RowDetailValue label="Phone" value={row.raw.phone || "-"} />
                    <RowDetailValue label="Legacy Grade" value={row.raw.grade || "-"} />
                    <RowDetailValue label="Branch" value={row.raw.branch || "-"} />
                    <RowDetailValue label="Student Category" value={row.raw.studentCategory || "-"} />
                    <RowDetailValue label="Classification" value={formatStudentMasterDuplicateGroupLabel(selectedStudentMasterDuplicateGroup.displayClassification)} />
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {studentMasterResolutionDiscardOpen && selectedStudentMasterDuplicateGroup ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4" role="presentation">
          <div
            className="w-full max-w-lg rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Discard unsaved resolution"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Unsaved changes</p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">Discard this unsaved resolution?</h3>
            <p className="mt-3 text-sm text-slate-600">
              Your selected decision or written reason has not been saved yet.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={keepEditingStudentMasterResolutionDialog}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={discardStudentMasterResolutionDialog}
                className="inline-flex items-center justify-center rounded-2xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/70"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {selectedRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="presentation"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={`Import row ${selectedRow.sourceRowNumber} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Details</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">
                  Source Row {selectedRow.sourceRowNumber}
                </h3>
                <p className="mt-1 text-sm text-slate-500">{selectedRow.sheetName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <RowDetailValue label="Raw Student ID" value={selectedRow.raw.studentId} />
              <RowDetailValue label="Normalized Student ID" value={selectedRow.normalized.studentId} />
              <RowDetailValue label="Student" value={selectedRow.raw.student} />
              <RowDetailValue label="Legacy Grade" value={selectedRow.legacyGrade || "-"} />
              <RowDetailValue label="Payment Period" value={selectedRow.normalized.paymentPeriod} />
              <RowDetailValue
                label="Amount"
                value={selectedRow.normalized.amount === null ? "-" : formatBirr(selectedRow.normalized.amount)}
              />
              <RowDetailValue label="Student Category" value={selectedRow.raw.feeCategory} />
              <RowDetailValue label="Status" value={selectedRow.raw.sourceStatus} />
              <RowDetailValue label="Date" value={selectedRow.normalized.date || selectedRow.raw.date || "-"} />
              <RowDetailValue label="Validation Result" value={selectedRow.validationResult} />
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Raw values</p>
                <dl className="mt-3 grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Phone</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.raw.phone || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount text</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.amountText || "-"}</dd>
                  </div>
                </dl>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Normalized values</p>
                <dl className="mt-3 grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Student name</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.studentName || "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Source status</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedRow.normalized.sourceStatus || "-"}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Validation messages</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-700">
                  {selectedRow.validationMessages.length ? (
                    selectedRow.validationMessages.map((message, index) => <li key={`${message}-${index}`}>- {message}</li>)
                  ) : (
                    <li>- No validation messages.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                  Proposed destination fields
                </p>
                <dl className="mt-3 space-y-3 text-sm">
                  {selectedRow.proposedDestinationFields.map((field) => (
                    <div key={field.label}>
                      <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">{field.label}</dt>
                      <dd className="mt-1 font-medium text-slate-900">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

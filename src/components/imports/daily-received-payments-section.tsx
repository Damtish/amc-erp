"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useFinanceShell } from "@/components/layout/finance-shell-context";
import { usePrototypeDailyReceivedPaymentsStore } from "@/lib/imports/daily-received-payments-indexeddb";
import { formatImportReportDateTime } from "@/lib/imports/export-reconciliation-report";
import { formatBirr, formatCount } from "@/lib/format";
import type {
  LegacyDailyReceivedPaymentsImportParseResult,
  LegacyDailyReceivedPaymentsImportRow,
  LegacyDailyReceivedPaymentsImportStatus,
  LegacyDailyReceivedPaymentBatchOutcome,
} from "@/types/received-transactions";

const reviewRequiredClassification = "Zero Amount \u2013 Review Required";

type DailyRowFilter =
  | "All"
  | "New Transactions"
  | "Already Imported"
  | "Warnings"
  | "Review Required"
  | "Errors"
  | "Zero Amount"
  | "Unmatched Students"
  | "Reference Conflicts";

export type DailyIssueResolution = {
  action: "Excluded from payment posting" | "Corrected amount";
  correctedAmount: number | null;
  originalAmount: number | null;
  reason: string;
  reviewer: string;
  resolvedAt: string;
  rowKey: string;
  sourceRowNumber: number;
  studentId: string;
  studentName: string;
  transactionReference: string;
  merchantReference: string;
  paymentDate: string;
};

type WorkflowStage = "Upload" | "Validate" | "Match" | "Review" | "Reconcile" | "Post";
type DailyReviewState = "Reviewed" | "Needs Review" | "Deferred";
type StatusTone = "emerald" | "amber" | "rose" | "sky" | "slate";
type IssueResolutionAction = DailyIssueResolution["action"];
type IssueActionSelection = IssueResolutionAction | "Ignore for now";

type IssueResolutionPlan = {
  autoReason: string;
  displayReason: string;
  issueLabel: string;
  primaryAction: IssueResolutionAction;
  primaryActionLabel: string;
  primaryActionSummary: string;
  showCorrectedAmount: boolean;
};

type DailyReceivedPaymentsSectionProps = {
  onPostBatch: (issueResolutions: DailyIssueResolution[]) => Promise<LegacyDailyReceivedPaymentBatchOutcome>;
  onRemoveFile: () => void;
  posting: boolean;
  result: LegacyDailyReceivedPaymentsImportParseResult;
};

export type DailyPostingReadiness = {
  approvedTransactionCount: number;
  amountReadyToPost: number;
  blockingIssueCount: number;
  blockingReasons: string[];
  blockingRows: LegacyDailyReceivedPaymentsImportRow[];
  excludedRowCount: number;
  ready: boolean;
  unresolvedBlockingRows: LegacyDailyReceivedPaymentsImportRow[];
  unresolvedIssueCount: number;
};

function RowStat({
  label,
  tone = "bg-slate-50",
  value,
}: {
  label: string;
  tone?: string;
  value: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 p-4 shadow-sm ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
    </div>
  );
}

function StatusPill({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  const toneClassMap: Record<StatusTone, string> = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    sky: "border-sky-200 bg-sky-50 text-sky-800",
    slate: "border-slate-200 bg-slate-100 text-slate-700",
  };

  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${toneClassMap[tone]}`}>{children}</span>
  );
}

function getClassificationTone(classification: LegacyDailyReceivedPaymentsImportStatus) {
  switch (classification) {
    case "Already Imported":
    case "Already Imported - Exact Reference Match":
    case "Already Imported - Composite Match":
      return "slate" as const;
    case "Potential Duplicate":
    case "Review Required":
    case "Zero Amount \u2013 Review Required":
      return "amber" as const;
    case "Reference Conflict":
    case "Error":
      return "rose" as const;
    case "Unmatched Student":
      return "sky" as const;
    default:
      return "emerald" as const;
  }
}

function getValidationTone(validationResult: LegacyDailyReceivedPaymentsImportRow["validationResult"]) {
  switch (validationResult) {
    case "Error":
      return "rose" as const;
    case "Warning":
      return "amber" as const;
    default:
      return "emerald" as const;
  }
}

function getRowKey(row: LegacyDailyReceivedPaymentsImportRow) {
  return `${row.sourceRowNumber}-${row.duplicateKey}`;
}

function isBlockingReviewRow(row: LegacyDailyReceivedPaymentsImportRow) {
  return (
    row.validationResult === "Error" ||
    row.classification === "Reference Conflict" ||
    row.classification === "Unmatched Student" ||
    row.classification === "Potential Duplicate" ||
    row.classification === "Review Required" ||
    row.classification === reviewRequiredClassification
  );
}

function getRowIssueType(row: LegacyDailyReceivedPaymentsImportRow) {
  const plan = getIssueResolutionPlan(row);

  if (row.validationResult === "Error") {
    return plan.issueLabel;
  }

  if (row.classification === "Reference Conflict") {
    return plan.issueLabel;
  }

  if (row.classification === "Unmatched Student") {
    return plan.issueLabel;
  }

  if (row.classification === "Potential Duplicate") {
    return plan.issueLabel;
  }

  if (row.classification === reviewRequiredClassification) {
    return plan.issueLabel;
  }

  if (row.classification === "Review Required") {
    return plan.issueLabel;
  }

  if (row.validationResult === "Warning") {
    return plan.issueLabel;
  }

  return "Review";
}

function getFilterCount(rows: LegacyDailyReceivedPaymentsImportRow[], filter: DailyRowFilter) {
  return rows.filter((row) => matchesFilter(row, filter)).length;
}

function getReviewFilterForRow(row: LegacyDailyReceivedPaymentsImportRow): DailyRowFilter {
  if (row.validationResult === "Error") {
    return "Errors";
  }

  return "Review Required";
}

function matchesFilter(row: LegacyDailyReceivedPaymentsImportRow, filter: DailyRowFilter) {
  switch (filter) {
    case "All":
      return true;
    case "New Transactions":
      return row.classification === "New Transaction";
    case "Already Imported":
      return row.classification.startsWith("Already Imported");
    case "Warnings":
      return row.validationResult === "Warning" && !isBlockingReviewRow(row);
    case "Review Required":
      return row.classification === "Potential Duplicate" || row.classification === "Review Required";
    case "Errors":
      return row.validationResult === "Error";
    case "Zero Amount":
      return row.classification === reviewRequiredClassification;
    case "Unmatched Students":
      return row.classification === "Unmatched Student";
    case "Reference Conflicts":
      return row.classification === "Reference Conflict";
  }
}

function getWorkflowStage(summary: LegacyDailyReceivedPaymentsImportParseResult["summary"]): WorkflowStage {
  if (summary.errorRows > 0) {
    return "Validate";
  }

  if (summary.referenceConflictRows > 0 || summary.unmatchedStudentRows > 0 || summary.potentialDuplicateRows > 0) {
    return "Match";
  }

  if (summary.reviewRequiredRows > 0 || summary.warningRows > 0) {
    return "Review";
  }

  if (summary.difference !== 0) {
    return "Reconcile";
  }

  return "Post";
}

function getWorkflowStageIndex(stage: WorkflowStage) {
  return ["Upload", "Validate", "Match", "Review", "Reconcile", "Post"].indexOf(stage);
}

function isBlockingPaymentIssue(row: LegacyDailyReceivedPaymentsImportRow) {
  return (
    row.validationResult === "Error" ||
    row.classification === "Reference Conflict" ||
    row.classification === "Unmatched Student" ||
    row.classification === reviewRequiredClassification
  );
}

function getCurrentStatus(blockingIssueCount: number) {
  if (blockingIssueCount > 0) {
    return { label: "Blocked", tone: "rose" as const };
  }

  return { label: "Ready to Post", tone: "emerald" as const };
}

function getBlockingReasonForRow(row: LegacyDailyReceivedPaymentsImportRow) {
  return getIssueResolutionPlan(row).displayReason;
}

function getIssueReasonTemplate(row: LegacyDailyReceivedPaymentsImportRow, action: IssueResolutionAction, plan = getIssueResolutionPlan(row)) {
  if (action === "Corrected amount") {
    if (/amount/i.test(plan.displayReason)) {
      return "Corrected after Finance confirmed the amount.";
    }

    return "Corrected after Finance review.";
  }

  return plan.autoReason;
}

function getIssueActionLabel(action: IssueResolutionAction) {
  return action === "Excluded from payment posting" ? "Exclude Payment" : "Save Correction";
}

function getIssueActionLoadingLabel(action: IssueActionSelection) {
  switch (action) {
    case "Excluded from payment posting":
      return "Excluding...";
    case "Corrected amount":
      return "Updating...";
    case "Ignore for now":
      return "Ignoring...";
    default:
      return "Saving...";
  }
}

function hasAmountMismatchNote(row: LegacyDailyReceivedPaymentsImportRow) {
  const combinedNotes = row.notes.join(" ").toLowerCase();

  return /(amount|payment).*(differs|mismatch|incorrect|should|expected)/i.test(combinedNotes);
}

function getIssueResolutionPlan(row: LegacyDailyReceivedPaymentsImportRow): IssueResolutionPlan {
  const note = row.notes.find((entry) => entry.trim()) ?? "";
  const amountText = row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount);

  if (row.normalized.amount === 0 || row.classification === reviewRequiredClassification || row.warningCodes.includes("zero-amount-review")) {
    return {
      autoReason: "Excluded because the amount is ETB 0.",
      displayReason: `This payment cannot be posted because the amount is ETB 0.`,
      issueLabel: "Amount is ETB 0",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This payment is empty and should not be posted.",
      showCorrectedAmount: false,
    };
  }

  if (row.warningCodes.includes("missing-references")) {
    return {
      autoReason: "Excluded because the transaction and merchant references are missing.",
      displayReason: "This payment cannot be posted because the transaction reference and merchant reference are missing.",
      issueLabel: "Missing transaction reference",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This payment is missing the references needed to post safely.",
      showCorrectedAmount: false,
    };
  }

  if (row.classification === "Reference Conflict") {
    return {
      autoReason: "Excluded because the transaction or merchant reference conflicts with another row.",
      displayReason: note || "This payment conflicts with another transaction reference or merchant reference.",
      issueLabel: "Reference conflict",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This payment conflicts with another posted or source row.",
      showCorrectedAmount: false,
    };
  }

  if (row.classification === "Potential Duplicate") {
    return {
      autoReason: "Excluded because the payment appears to be a duplicate.",
      displayReason: note || "This payment appears to be a duplicate of another row and should be reviewed.",
      issueLabel: "Duplicate payment",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This row looks like a duplicate payment.",
      showCorrectedAmount: false,
    };
  }

  if (row.classification === "Unmatched Student") {
    return {
      autoReason: "Excluded because the student ID could not be matched.",
      displayReason: note || "This payment cannot be matched to a known student record.",
      issueLabel: "Student does not exist",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This payment cannot be linked to a valid student.",
      showCorrectedAmount: false,
    };
  }

  if (hasAmountMismatchNote(row)) {
    return {
      autoReason: "Corrected after Finance confirmed the amount.",
      displayReason: note || `The imported amount (${amountText}) differs from the confirmed amount.`,
      issueLabel: "Amount mismatch",
      primaryAction: "Corrected amount",
      primaryActionLabel: "Save Correction",
      primaryActionSummary: "The payment amount needs a Finance-confirmed correction.",
      showCorrectedAmount: true,
    };
  }

  if (row.validationResult === "Warning") {
    return {
      autoReason: "Excluded because the row still needs Finance review.",
      displayReason: note || "This payment needs Finance review before posting.",
      issueLabel: "Review required",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This payment needs a cautious review before posting.",
      showCorrectedAmount: false,
    };
  }

  if (row.validationResult === "Error") {
    const validationNote = note || "This payment failed validation and must be reviewed.";

    return {
      autoReason: "Excluded because the row failed validation.",
      displayReason: validationNote,
      issueLabel: note ? validationNote : "Validation issue",
      primaryAction: "Excluded from payment posting",
      primaryActionLabel: "Exclude Payment",
      primaryActionSummary: "This row failed validation and should not post automatically.",
      showCorrectedAmount: false,
    };
  }

  return {
    autoReason: "Excluded because the row still needs Finance review.",
    displayReason: note || "This payment needs Finance review before posting.",
    issueLabel: "Review required",
    primaryAction: "Excluded from payment posting",
    primaryActionLabel: "Exclude Payment",
    primaryActionSummary: "This payment needs a cautious review before posting.",
    showCorrectedAmount: false,
  };
}

export function buildDailyPostingReadiness(
  rows: LegacyDailyReceivedPaymentsImportRow[],
  issueResolutions: DailyIssueResolution[],
  summary: LegacyDailyReceivedPaymentsImportParseResult["summary"],
): DailyPostingReadiness {
  const blockingRows = rows.filter(isBlockingPaymentIssue);
  const resolvedRowKeys = new Set(issueResolutions.map((entry) => entry.rowKey));
  const unresolvedBlockingRows = blockingRows.filter((row) => !resolvedRowKeys.has(getRowKey(row)));
  const blockingReasons = unresolvedBlockingRows.map((row) => getBlockingReasonForRow(row));
  const excludedRowCount = issueResolutions.filter((entry) => entry.action === "Excluded from payment posting").length;
  const amountAdjustment = issueResolutions.reduce((total, entry) => {
    if (entry.action === "Excluded from payment posting") {
      return total - (entry.originalAmount ?? 0);
    }

    if (entry.action === "Corrected amount" && entry.correctedAmount !== null) {
      return total + entry.correctedAmount - (entry.originalAmount ?? 0);
    }

    return total;
  }, 0);

  return {
    approvedTransactionCount: Math.max(0, summary.processedRows - unresolvedBlockingRows.length),
    amountReadyToPost: summary.newTotal + amountAdjustment,
    blockingIssueCount: unresolvedBlockingRows.length,
    blockingReasons,
    blockingRows,
    excludedRowCount,
    ready: unresolvedBlockingRows.length === 0,
    unresolvedBlockingRows,
    unresolvedIssueCount: unresolvedBlockingRows.length,
  };
}

function scrollToElement(elementId: string) {
  const element = document.getElementById(elementId);

  element?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function RowDetailsCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-slate-950">{value}</p>
    </div>
  );
}

export function DailyReceivedPaymentsSection({
  onPostBatch,
  onRemoveFile,
  posting,
  result,
}: DailyReceivedPaymentsSectionProps) {
  const { summary } = result;
  const { generatedBy, userRole } = useFinanceShell();
  const { store: dailyStore } = usePrototypeDailyReceivedPaymentsStore();
  const workflowStage = getWorkflowStage(summary);
  const [selectedFilter, setSelectedFilter] = useState<DailyRowFilter>("All");
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const [activeIssueRowKey, setActiveIssueRowKey] = useState<string | null>(null);
  const [advancedDetailsOpen, setAdvancedDetailsOpen] = useState(false);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueMoreOptionsOpen, setIssueMoreOptionsOpen] = useState(false);
  const [issueResolutionNotice, setIssueResolutionNotice] = useState("");
  const [issueAuditTrail, setIssueAuditTrail] = useState<DailyIssueResolution[]>([]);
  const [issueResolutionDraft, setIssueResolutionDraft] = useState<{
    correctedAmount: string;
    reason: string;
  }>({
    correctedAmount: "",
    reason: "",
  });
  const [issueSelectedAction, setIssueSelectedAction] = useState<IssueResolutionAction>("Excluded from payment posting");
  const [issueReasonTouched, setIssueReasonTouched] = useState(false);
  const [issueSavingAction, setIssueSavingAction] = useState<IssueActionSelection | null>(null);
  const [postConfirmOpen, setPostConfirmOpen] = useState(false);
  const [postError, setPostError] = useState("");
  const [postOutcome, setPostOutcome] = useState<LegacyDailyReceivedPaymentBatchOutcome | null>(null);
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);
  const [reviewStates, setReviewStates] = useState<Record<string, DailyReviewState>>({});
  const rowDetailsSectionRef = useRef<HTMLElement | null>(null);
  const issueModalRef = useRef<HTMLDivElement | null>(null);

  const allRows = result.rows;

  const filterOptions = useMemo<DailyRowFilter[]>(
    () => [
      "All",
      "New Transactions",
      "Already Imported",
      "Warnings",
      "Review Required",
      "Errors",
      "Zero Amount",
      "Unmatched Students",
      "Reference Conflicts",
    ],
    [],
  );

  const rowCounts = useMemo(
    () =>
      Object.fromEntries(filterOptions.map((filter) => [filter, getFilterCount(allRows, filter)])) as Record<DailyRowFilter, number>,
    [allRows, filterOptions],
  );

  const attentionRows = useMemo(() => allRows.filter(isBlockingReviewRow), [allRows]);

  const filteredRows = useMemo(
    () => allRows.filter((row) => matchesFilter(row, selectedFilter)),
    [allRows, selectedFilter],
  );

  const selectedRowIndex = useMemo(() => {
    if (!selectedRowKey) {
      return -1;
    }

    return filteredRows.findIndex((row) => getRowKey(row) === selectedRowKey);
  }, [filteredRows, selectedRowKey]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const safeCurrentPage = selectedRowIndex >= 0 ? Math.floor(selectedRowIndex / rowsPerPage) + 1 : Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage;
    return filteredRows.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredRows, rowsPerPage, safeCurrentPage]);

  const selectedRow = useMemo(
    () => allRows.find((row) => getRowKey(row) === selectedRowKey) ?? null,
    [allRows, selectedRowKey],
  );

  const postingReadiness = useMemo(
    () => buildDailyPostingReadiness(allRows, issueAuditTrail, summary),
    [allRows, issueAuditTrail, summary],
  );
  const hasPostedOutcome = Boolean(postOutcome);
  const unresolvedBlockingIssueRows = postingReadiness.unresolvedBlockingRows;
  const activeIssueRow = useMemo(
    () =>
      unresolvedBlockingIssueRows.find((row) => getRowKey(row) === activeIssueRowKey) ??
      unresolvedBlockingIssueRows[0] ??
      null,
    [activeIssueRowKey, unresolvedBlockingIssueRows],
  );
  const activeIssueIndex = activeIssueRow
    ? unresolvedBlockingIssueRows.findIndex((row) => getRowKey(row) === getRowKey(activeIssueRow))
    : -1;
  const activeIssuePlan = useMemo(() => (activeIssueRow ? getIssueResolutionPlan(activeIssueRow) : null), [activeIssueRow]);
  const readyToPostTransactionCount = postingReadiness.approvedTransactionCount;
  const readyToPostAmount = postingReadiness.amountReadyToPost;
  const postedSourceRowCount = postOutcome?.sourceRowCount ?? summary.sourceRows;
  const postedTransactionCount = postOutcome?.createdCount ?? readyToPostTransactionCount;
  const postedExistingCount = postOutcome?.existingCount ?? summary.alreadyImportedRows;
  const postedExcludedCount = hasPostedOutcome
    ? Math.max(0, postedSourceRowCount - postedTransactionCount - postedExistingCount)
    : postingReadiness.excludedRowCount;
  const postedAmount = postOutcome?.postedAmount ?? readyToPostAmount;
  const isBlocked = !postingReadiness.ready;
  const blockingReason = postingReadiness.blockingReasons[0] ?? "";
  const currentStatus = hasPostedOutcome
    ? { label: "Posted", tone: "emerald" as const }
    : getCurrentStatus(postingReadiness.blockingIssueCount);

  const workflowSteps: Array<{ id: WorkflowStage; label: string }> = [
    { id: "Upload", label: "Upload" },
    { id: "Validate", label: "Validate" },
    { id: "Match", label: "Match" },
    { id: "Review", label: "Review" },
    { id: "Reconcile", label: "Reconcile" },
    { id: "Post", label: "Post" },
  ];

  const reviewStateLabel = selectedRow ? reviewStates[getRowKey(selectedRow)] ?? "Needs Review" : "Needs Review";

  function updateReviewState(nextState: DailyReviewState) {
    if (!selectedRow) {
      return;
    }

    const rowKey = getRowKey(selectedRow);
    setReviewStates((current) => ({
      ...current,
      [rowKey]: nextState,
    }));
  }

  function initializeIssueDraft(row: LegacyDailyReceivedPaymentsImportRow) {
    const plan = getIssueResolutionPlan(row);

    setIssueSelectedAction(plan.primaryAction);
    setIssueResolutionDraft({
      correctedAmount: "",
      reason: plan.autoReason,
    });
    setIssueReasonTouched(false);
    setIssueMoreOptionsOpen(false);
    setIssueResolutionNotice("");
  }

  function openIssueForRow(row: LegacyDailyReceivedPaymentsImportRow) {
    const rowKey = getRowKey(row);

    setSelectedFilter(getReviewFilterForRow(row));
    setSelectedRowKey(rowKey);
    setCurrentPage(1);
    setActiveIssueRowKey(rowKey);
    initializeIssueDraft(row);
    setIssueModalOpen(true);
    window.requestAnimationFrame(() => {
      issueModalRef.current?.focus({ preventScroll: true });
    });
  }

  function openFirstIssue() {
    const nextRow = activeIssueRow ?? unresolvedBlockingIssueRows[0] ?? postingReadiness.blockingRows[0] ?? null;

    if (!nextRow) {
      return;
    }

    openIssueForRow(nextRow);
  }

  function closeIssueModal() {
    setIssueModalOpen(false);
    setIssueMoreOptionsOpen(false);
    setIssueSavingAction(null);
  }

  function requestPostPayments() {
    if (hasPostedOutcome || isBlocked || isSubmittingPost || posting || dailyStore.posting) {
      return;
    }

    setPostError("");
    setPostConfirmOpen(true);
  }

  async function confirmAndPostPayments() {
    const latestReadiness = buildDailyPostingReadiness(allRows, issueAuditTrail, summary);

    if (hasPostedOutcome || isSubmittingPost || posting || dailyStore.posting) {
      return;
    }

    if (!latestReadiness.ready) {
      setPostConfirmOpen(false);
      setPostError(latestReadiness.blockingReasons[0] ?? "The batch still contains blocking rows.");
      return;
    }

    setIsSubmittingPost(true);
    setPostError("");

    try {
      const outcome = await onPostBatch(issueAuditTrail);
      setPostOutcome(outcome);
      setPostConfirmOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Payments could not be posted. No payment records were saved.";
      setPostConfirmOpen(false);
      setPostError(message);
    } finally {
      setIsSubmittingPost(false);
    }
  }

  async function recordIssueResolution(action: IssueResolutionAction, row: LegacyDailyReceivedPaymentsImportRow) {
    const originalAmount = row.normalized.amount ?? 0;
    const correctedAmount = action === "Corrected amount" ? Number(issueResolutionDraft.correctedAmount) : null;

    if (action === "Corrected amount" && (!Number.isFinite(correctedAmount) || correctedAmount === null || correctedAmount <= 0)) {
      setIssueResolutionNotice("Enter a valid corrected amount.");
      return;
    }

    const plan = getIssueResolutionPlan(row);
    const reason = issueResolutionDraft.reason.trim() || plan.autoReason;
    const resolvedAt = new Date().toISOString();

    setIssueSavingAction(action);
    setIssueResolutionNotice("");
    try {
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });

      setIssueAuditTrail((current) => [
        ...current,
        {
          action,
          correctedAmount,
          originalAmount,
          reason,
          reviewer: "AMC Staff / Finance Head",
          resolvedAt,
          rowKey: getRowKey(row),
          sourceRowNumber: row.sourceRowNumber,
          studentId: row.normalized.studentId || row.raw.studentId || "-",
          studentName: row.normalized.name || row.raw.name || "-",
          transactionReference: row.normalized.reference || row.raw.reference || "-",
          merchantReference: row.normalized.merchantReference || row.raw.merchantReference || "-",
          paymentDate: row.normalized.paidOn || row.raw.paidOn || "-",
        },
      ]);

      setIssueResolutionNotice(
        action === "Corrected amount" ? "Payment correction saved successfully." : "Payment excluded successfully.",
      );
      setIssueModalOpen(false);
      setActiveIssueRowKey(null);
      setIssueMoreOptionsOpen(false);
      setIssueSelectedAction("Excluded from payment posting");
    } finally {
      setIssueSavingAction(null);
    }
  }

  async function ignoreIssueForNow() {
    if (!activeIssueRow) {
      return;
    }

    setIssueSavingAction("Ignore for now");
    try {
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });

      setIssueModalOpen(false);
      setActiveIssueRowKey(null);
      setIssueMoreOptionsOpen(false);
      setIssueResolutionNotice("");
    } finally {
      setIssueSavingAction(null);
    }
  }

  function selectIssueAction(action: IssueResolutionAction) {
    const row = activeIssueRow ?? unresolvedBlockingIssueRows[0] ?? postingReadiness.blockingRows[0] ?? null;

    if (!row) {
      return;
    }

    const plan = getIssueResolutionPlan(row);

    setIssueSelectedAction(action);
    setIssueMoreOptionsOpen(false);
    setIssueResolutionDraft((current) => ({
      ...current,
      correctedAmount: action === "Corrected amount" ? current.correctedAmount : "",
      reason: issueReasonTouched ? current.reason : getIssueReasonTemplate(row, action, plan),
    }));
  }

  useEffect(() => {
    if (!selectedRow || issueModalOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      rowDetailsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [issueModalOpen, selectedRow]);

  useEffect(() => {
    if (!issueModalOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      issueModalRef.current?.focus({ preventScroll: true });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [issueModalOpen, activeIssueRowKey]);

  return (
    <section className="space-y-5 pb-32">
      <section className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Daily payment report</p>
            <h3 className="mt-2 text-2xl font-semibold text-slate-950">
              {hasPostedOutcome ? "Batch Posted Successfully" : "Simple posting summary"}
            </h3>
            <div className="mt-4 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 xl:grid-cols-4">
              {hasPostedOutcome ? (
                <>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">Batch Status</p>
                    <p className="mt-1 text-lg font-semibold text-emerald-900">Posted</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Source Rows</p>
                    <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(postedSourceRowCount)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Transactions Posted</p>
                    <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(postedTransactionCount)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Already Existing</p>
                    <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(postedExistingCount)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Excluded Rows</p>
                    <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(postedExcludedCount)}</p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">Posted Amount</p>
                    <p className="mt-1 text-lg font-semibold text-emerald-900">{formatBirr(postedAmount)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Batch ID</p>
                    <p className="mt-1 break-all text-sm font-semibold text-slate-950">{postOutcome?.batchId ?? "-"}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Posted Time</p>
                    <p className="mt-1 text-sm font-semibold text-slate-950">
                      {postOutcome ? formatImportReportDateTime(new Date(postOutcome.importedAt)) : "-"}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">{formatCount(summary.sourceRows)} rows read</div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">{formatBirr(summary.sourceTotal)} source total</div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                    {formatCount(postingReadiness.blockingIssueCount)} issue{postingReadiness.blockingIssueCount === 1 ? "" : "s"} must be fixed
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">{formatBirr(readyToPostAmount)} ready to post</div>
                </>
              )}
            </div>
            <p className="mt-4 text-sm text-slate-600">
              {hasPostedOutcome ? (
                <>
                  This payment report has been posted successfully.{" "}
                  <button
                    type="button"
                    onClick={() => scrollToElement("daily-payment-history")}
                    className="font-semibold text-emerald-800 underline decoration-emerald-300 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70"
                  >
                    View posted batch history
                  </button>
                </>
              ) : (
                <>
                  {formatCount(summary.warningRows)} source values were standardized automatically.{" "}
                  <button
                    type="button"
                    onClick={() => setAdvancedDetailsOpen(true)}
                    className="font-semibold text-amber-800 underline decoration-amber-300 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    View details
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 lg:justify-end">
            {hasPostedOutcome ? (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 opacity-100 focus-visible:outline-none"
                >
                  âœ“ Payments Posted
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveFile();
                  }}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Upload Another Payment Report
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openFirstIssue}
                  disabled={postingReadiness.unresolvedBlockingRows.length === 0}
                  className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  {postingReadiness.unresolvedBlockingRows.length > 0
                    ? `Fix ${formatCount(postingReadiness.unresolvedBlockingRows.length)} Issue`
                    : "All Issues Resolved"}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToElement("upload-source-file-heading")}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Replace File
                </button>
                <button
                  type="button"
                  onClick={onRemoveFile}
                  disabled={posting || isBlocked}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Remove File
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <section
        id="daily-simple-posting"
        className="sticky bottom-0 z-30 rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_-16px_32px_rgba(15,23,42,0.08)]"
        aria-label="Daily posting action bar"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
                currentStatus.tone === "emerald"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.22em] opacity-80">Status</p>
              <p className="mt-1 text-lg">{currentStatus.label}</p>
            </div>

            {hasPostedOutcome ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Transactions posted</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatCount(postedTransactionCount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Posted amount</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(postedAmount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Already existing</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatCount(postedExistingCount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Excluded rows</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatCount(postedExcludedCount)}</p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Transactions ready</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatCount(readyToPostTransactionCount)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Amount ready to post</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(readyToPostAmount)}</p>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 lg:max-w-xl lg:items-end">
            {hasPostedOutcome ? (
              <p className="max-w-xl text-sm text-emerald-700">
                Batch ID {postOutcome?.batchId ?? "-"} posted at {postOutcome ? formatImportReportDateTime(new Date(postOutcome.importedAt)) : "-"}.
              </p>
            ) : isBlocked ? (
              <p className="max-w-xl text-sm font-medium text-rose-700">{blockingReason}</p>
            ) : (
              <p className="max-w-xl text-sm text-slate-600">Ready to post the approved payment transactions.</p>
            )}

            {hasPostedOutcome ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-800 opacity-100 focus-visible:outline-none"
                >
                  ✓ Payments Posted
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveFile();
                  }}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Upload Another Payment Report
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={requestPostPayments}
                disabled={isSubmittingPost || posting || dailyStore.posting || isBlocked}
                className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                {isSubmittingPost || posting || dailyStore.posting ? "Preparing..." : "Post Payments"}
              </button>
            )}
          </div>
        </div>
        {issueResolutionNotice ? (
          <p className="mt-3 text-sm font-medium text-emerald-700" aria-live="polite">
            {issueResolutionNotice}
          </p>
        ) : null}
        {postError ? (
          <p className="mt-2 text-sm font-medium text-rose-700" aria-live="assertive">
            {postError}
          </p>
        ) : null}
      </section>

      {postConfirmOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
          role="presentation"
          onClick={() => setPostConfirmOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl outline-none"
            role="dialog"
            aria-modal="true"
            aria-label="Post payments?"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Post payments?</p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">
                  Post {formatCount(readyToPostTransactionCount)} payment transactions totaling {formatBirr(readyToPostAmount)}?
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Transactions: {formatCount(readyToPostTransactionCount)} Â· Amount: {formatBirr(readyToPostAmount)} Â· Excluded rows:{" "}
                  {formatCount(postingReadiness.excludedRowCount)} Â· Batch date range:{" "}
                  {summary.paymentDateRangeStart || "-"} to {summary.paymentDateRangeEnd || "-"} Â· Finance user: {generatedBy || userRole}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingPost || posting || dailyStore.posting}
                onClick={() => setPostConfirmOpen(false)}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Cancel
              </button>
            </div>

            {dailyStore.posting ? (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p className="font-semibold text-slate-950">{dailyStore.postingStep || "Preparing payment records"}</p>
                <p className="mt-1">
                  {dailyStore.postingStep === "Posting complete"
                    ? "Posting complete"
                    : `${dailyStore.postingStep || "Preparing payment records"}: ${formatCount(dailyStore.postingProcessed)} of ${formatCount(dailyStore.postingTotal || readyToPostTransactionCount)}`}
                </p>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingPost || posting || dailyStore.posting}
                onClick={() => setPostConfirmOpen(false)}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void confirmAndPostPayments();
                }}
                disabled={isSubmittingPost || posting || dailyStore.posting}
                className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                {isSubmittingPost || posting || dailyStore.posting ? "Preparing..." : "Confirm and Post"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <details
        open={advancedDetailsOpen}
        onToggle={(event) => setAdvancedDetailsOpen(event.currentTarget.open)}
        className="rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-sm"
      >
        <summary className="cursor-pointer list-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70">
          Advanced details
        </summary>
        <div className="mt-4 space-y-5">
      <div
        className="sticky top-[6.75rem] z-30 rounded-[1.75rem] border border-slate-200 bg-white/95 p-3 shadow-[0_16px_36px_rgba(15,23,42,0.08)] backdrop-blur"
        aria-label="Daily import workflow"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Daily Received-Payment Workflow</p>
            <p className="mt-1 text-sm text-slate-600">
              Stage {getWorkflowStageIndex(workflowStage) + 1} of 6 is active. Use the workflow steps to jump to the relevant review area.
            </p>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold ${
            currentStatus.tone === "emerald"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}>
            <span className="h-2.5 w-2.5 rounded-full bg-current" />
            Current status: {currentStatus.label}
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
          {workflowSteps.map((stage, index) => {
            const isActive = stage.id === workflowStage;
            const isComplete = index < getWorkflowStageIndex(workflowStage);

            return (
                <button
                  key={stage.id}
                  type="button"
                onClick={() =>
                  scrollToElement(
                    stage.id === "Upload"
                      ? "upload-source-file-heading"
                      : stage.id === "Validate"
                        ? "daily-import-summary"
                        : stage.id === "Match"
                          ? "daily-import-issues"
                          : stage.id === "Review"
                            ? "daily-import-preview"
                            : "daily-import-posting",
                  )
                }
                className={`flex items-center justify-between rounded-2xl border px-3 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                  isActive
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : isComplete
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
                aria-label={`Jump to ${stage.label} step`}
              >
                <span>{stage.label}</span>
                <span className="text-xs font-semibold uppercase tracking-[0.18em]">{index + 1}</span>
              </button>
            );
          })}
        </div>
      </div>

      <section
        id="daily-import-summary"
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="daily-import-summary-heading"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Legacy Daily Received Payments Import</p>
            <h3 id="daily-import-summary-heading" className="mt-2 text-xl font-semibold text-slate-950">
              Daily received-payment workbook recognized and processed
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              The parser preserves raw values, normalized values, matching status, and row-level classifications for review and posting.
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            {workflowStage}
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <RowStat label="Source Rows" value={formatCount(summary.sourceRows)} />
          <RowStat label="New Transactions" tone="bg-emerald-50" value={formatCount(summary.newRows)} />
          <RowStat label="Already Imported" value={formatCount(summary.alreadyImportedRows)} />
          <RowStat label="Review Required" tone="bg-amber-50" value={formatCount(summary.reviewRequiredRows)} />
          <RowStat label="Errors" tone="bg-rose-50" value={formatCount(summary.errorRows)} />
          <RowStat label="Source Total" tone="bg-amber-50" value={formatBirr(summary.sourceTotal)} />
          <RowStat label="Amount Ready to Post" tone="bg-emerald-50" value={formatBirr(readyToPostAmount)} />
          <RowStat label="Difference" tone="bg-slate-50" value={formatBirr(summary.difference)} />
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Reference review</p>
            <div className="mt-3 grid gap-2 text-sm text-slate-700">
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Unique transaction refs</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.uniqueTransactionReferences)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Unique merchant refs</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.uniqueMerchantReferences)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Missing reference rows</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.missingReferenceRows)}</span>
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Report date range</p>
            <div className="mt-3 grid gap-2 text-sm text-slate-700">
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Start</span>
                <span className="font-semibold text-slate-950">{summary.paymentDateRangeStart || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>End</span>
                <span className="font-semibold text-slate-950">{summary.paymentDateRangeEnd || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Unique students</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.uniqueStudentIds)}</span>
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Workflow totals</p>
            <div className="mt-3 grid gap-2 text-sm text-slate-700">
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Importable rows</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.importableRows)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Importable total</span>
                <span className="font-semibold text-slate-950">{formatBirr(summary.importableTotal)}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
                <span>Matched students</span>
                <span className="font-semibold text-slate-950">{formatCount(summary.matchedStudentRows)}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="daily-import-issues"
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="daily-import-issues-heading"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Issues requiring attention</p>
            <h3 id="daily-import-issues-heading" className="mt-2 text-xl font-semibold text-slate-950">
              Blocking and review-required rows
            </h3>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {formatCount(attentionRows.length)} attention row{attentionRows.length === 1 ? "" : "s"}
          </div>
        </div>

        {attentionRows.length ? (
          <div className="mt-5 grid gap-3">
            {attentionRows.slice(0, 8).map((row) => (
              <article
                key={getRowKey(row)}
                className={`rounded-2xl border p-4 shadow-sm transition ${
                  selectedRowKey === getRowKey(row)
                    ? "border-amber-300 bg-amber-50/70 ring-2 ring-amber-200/80"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Source Row</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">{row.sourceRowNumber}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Student ID</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">{row.normalized.studentId || "-"}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Student Name</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">{row.normalized.name || "-"}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Issue Type</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">{getRowIssueType(row)}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Amount</p>
                      <p className="mt-1 text-sm font-semibold text-slate-950">
                        {row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={getValidationTone(row.validationResult)}>{row.validationResult}</StatusPill>
                    <StatusPill tone={getClassificationTone(row.classification)}>{row.classification}</StatusPill>
                    <button
                      type="button"
                      onClick={() => openIssueForRow(row)}
                      className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      View and Resolve
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-600">
            No blocking or review-required rows detected.
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Filters</p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">Focus on a specific row state</h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium">
              Showing {formatCount(filteredRows.length)} of {formatCount(allRows.length)} rows
            </span>
            <label className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Rows</span>
              <select
                value={rowsPerPage}
                onChange={(event) => setRowsPerPage(Number(event.target.value))}
                className="rounded-full border border-transparent bg-transparent text-sm font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                {[25, 50, 100].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {filterOptions.map((filter) => {
            const active = selectedFilter === filter;

            return (
                <button
                key={filter}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedFilter(filter);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                  active
                    ? "border-slate-950 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{filter}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? "bg-white/15" : "bg-slate-100 text-slate-700"}`}>
                  {formatCount(rowCounts[filter])}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section
        id="daily-import-posting"
        className="sticky bottom-0 z-30 rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_-16px_32px_rgba(15,23,42,0.08)]"
        aria-label="Daily posting action bar"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
                currentStatus.tone === "emerald"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.22em] opacity-80">Current status</p>
              <p className="mt-1 text-lg">{currentStatus.label}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Amount ready to post</p>
              <p className="mt-1 text-2xl font-semibold text-slate-950">{formatBirr(readyToPostAmount)}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 lg:max-w-xl lg:items-end">
            {isBlocked ? (
              <p className="max-w-xl text-sm font-medium text-rose-700">{blockingReason}</p>
            ) : (
              <p className="max-w-xl text-sm text-slate-600">
                Ready to post the currently approved new transactions.
              </p>
            )}

            <button
              type="button"
              onClick={requestPostPayments}
              disabled={isSubmittingPost || posting || dailyStore.posting || isBlocked}
              className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              {isSubmittingPost || posting || dailyStore.posting ? "Preparing..." : "Post Daily Received Payments"}
            </button>
          </div>
        </div>
      </section>

      <section
        id="daily-import-preview"
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="daily-import-preview-heading"
      >
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Row Preview</p>
            <h3 id="daily-import-preview-heading" className="mt-2 text-xl font-semibold text-slate-950">
              Current page of matched source rows
            </h3>
          </div>
          <div className="text-sm text-slate-600">
            {formatCount(filteredRows.length)} filtered row{filteredRows.length === 1 ? "" : "s"} across {formatCount(totalPages)} page{totalPages === 1 ? "" : "s"}.
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={safeCurrentPage === 1}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Previous
            </button>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Page</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={safeCurrentPage}
                onChange={(event) => {
                  const nextPage = Number(event.target.value);
                  if (Number.isFinite(nextPage)) {
                    setCurrentPage(Math.min(Math.max(1, nextPage), totalPages));
                  }
                }}
                className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-900 outline-none focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
              />
              <span className="text-sm text-slate-600">of {formatCount(totalPages)}</span>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={safeCurrentPage === totalPages}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Next
            </button>
          </div>

          <div className="text-sm text-slate-600">
            Rows per page
              <select
                value={rowsPerPage}
                onChange={(event) => {
                  setRowsPerPage(Number(event.target.value));
                  setCurrentPage(1);
                }}
              className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-900 outline-none focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {[25, 50, 100].map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 hidden overflow-hidden rounded-3xl border border-slate-200 lg:block">
          <div className="overflow-x-auto">
            <div className="min-w-[1080px]">
              <div className="grid grid-cols-[64px_minmax(150px,1.3fr)_minmax(128px,0.95fr)_96px_minmax(150px,1.25fr)_128px_148px_120px] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                <div>Row</div>
                <div>Student</div>
                <div>Payment</div>
                <div>Period</div>
                <div>References</div>
                <div>Match</div>
                <div>Classification</div>
                <div>Action</div>
              </div>

              <div className="divide-y divide-slate-200 bg-white">
                {paginatedRows.length ? (
                  paginatedRows.map((row) => {
                    const rowKey = getRowKey(row);
                    return (
                      <div
                        key={rowKey}
                        className={`grid grid-cols-[64px_minmax(150px,1.3fr)_minmax(128px,0.95fr)_96px_minmax(150px,1.25fr)_128px_148px_120px] gap-3 px-4 py-4 text-sm transition ${
                          selectedRowKey === rowKey ? "bg-amber-50/70 ring-2 ring-inset ring-amber-200" : ""
                        }`}
                      >
                        <div className="font-semibold text-slate-950">{row.sourceRowNumber}</div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-950">{row.normalized.name || "-"}</p>
                          <p className="mt-1 truncate font-mono text-xs text-slate-500">{row.normalized.studentId || "-"}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-950">{row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}</p>
                          <p className="mt-1 text-xs text-slate-500">{row.normalized.paymentStatus || "-"}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{row.normalized.paymentPeriod || "-"}</p>
                          <p className="mt-1 text-xs text-slate-500">{row.normalized.academicYear || "-"}</p>
                        </div>
                        <div className="min-w-0 space-y-1 text-xs text-slate-600">
                          <p className="truncate">
                            <span className="font-semibold text-slate-500">Tx:</span> {row.normalized.reference || "-"}
                          </p>
                          <p className="truncate">
                            <span className="font-semibold text-slate-500">Merchant:</span> {row.normalized.merchantReference || "-"}
                          </p>
                        </div>
                        <div className="space-y-2">
                          <StatusPill tone={row.studentMatched ? "emerald" : "slate"}>{row.studentMatchResult}</StatusPill>
                          <StatusPill tone={getValidationTone(row.validationResult)}>{row.validationResult}</StatusPill>
                        </div>
                        <div className="space-y-2">
                          <StatusPill tone={getClassificationTone(row.classification)}>{row.classification}</StatusPill>
                          <p className="max-h-10 overflow-hidden text-xs text-slate-500">{row.notes[0] || "No notes."}</p>
                        </div>
                        <div className="flex items-start justify-end">
                          <button
                            type="button"
                            onClick={() => setSelectedRowKey(rowKey)}
                            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                          >
                            View
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="px-4 py-10 text-center text-sm text-slate-600">No rows match the current filter.</div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 lg:hidden">
          {paginatedRows.length ? (
            paginatedRows.map((row) => {
              const rowKey = getRowKey(row);

              return (
                <article
                  key={rowKey}
                  className={`rounded-2xl border p-4 shadow-sm transition ${
                    selectedRowKey === rowKey ? "border-amber-300 bg-amber-50/70 ring-2 ring-amber-200/80" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-950">Row {row.sourceRowNumber}</p>
                      <p className="text-xs text-slate-500">{row.normalized.name || "-"}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRowKey(rowKey)}
                      className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      View
                    </button>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs uppercase tracking-[0.18em] text-slate-500">Student ID</dt>
                      <dd className="mt-1 font-mono text-xs text-slate-900">{row.normalized.studentId || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.18em] text-slate-500">Payment</dt>
                      <dd className="mt-1 font-semibold text-slate-900">{row.normalized.amount === null ? "-" : formatBirr(row.normalized.amount)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.18em] text-slate-500">Period</dt>
                      <dd className="mt-1 font-medium text-slate-900">{row.normalized.paymentPeriod || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.18em] text-slate-500">Match</dt>
                      <dd className="mt-1">
                        <StatusPill tone={row.studentMatched ? "emerald" : "slate"}>{row.studentMatchResult}</StatusPill>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <StatusPill tone={getValidationTone(row.validationResult)}>{row.validationResult}</StatusPill>
                    <StatusPill tone={getClassificationTone(row.classification)}>{row.classification}</StatusPill>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-600">
              No rows match the current filter.
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing page {formatCount(safeCurrentPage)} of {formatCount(totalPages)} from {formatCount(filteredRows.length)} filtered rows.
          </p>
        </div>
      </section>

        </div>
      </details>

      {issueModalOpen && activeIssueRow && activeIssuePlan ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4"
          role="presentation"
          onClick={closeIssueModal}
        >
          <div
            ref={issueModalRef}
            tabIndex={-1}
            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeIssuePlan.issueLabel} for ${activeIssueRow.normalized.name || "selected payment"}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Issue {activeIssueIndex + 1} of {postingReadiness.unresolvedBlockingRows.length || 1}
                </p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">Problem</h3>
                <p className="mt-2 text-sm text-slate-600">The row below needs one clear Finance action before posting can continue.</p>
              </div>
              <button
                type="button"
                onClick={closeIssueModal}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-5 rounded-3xl border border-rose-200 bg-rose-50/70 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-rose-700">Problem</p>
                <span className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-800">
                  {activeIssuePlan.issueLabel}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <RowDetailsCard label="Student" value={activeIssueRow.normalized.name || activeIssueRow.raw.name || "-"} />
                <RowDetailsCard label="Student ID" value={activeIssueRow.normalized.studentId || activeIssueRow.raw.studentId || "-"} />
                <RowDetailsCard label="Payment" value={activeIssueRow.normalized.amount === null ? "-" : formatBirr(activeIssueRow.normalized.amount)} />
                <RowDetailsCard label="Current issue" value={activeIssuePlan.issueLabel} />
                <div className="sm:col-span-2 rounded-2xl border border-rose-200 bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-700">Reason</p>
                  <p className="mt-2 text-sm leading-6 text-slate-800">{activeIssuePlan.displayReason}</p>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-3xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Recommended Action</p>
                  <h4 className="mt-2 text-xl font-semibold text-slate-950">{activeIssuePlan.primaryActionLabel}</h4>
                  <p className="mt-1 text-sm text-slate-600">{activeIssuePlan.primaryActionSummary}</p>
                </div>
                <span className="inline-flex self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  Recommended
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void recordIssueResolution(issueSelectedAction, activeIssueRow);
                  }}
                  disabled={Boolean(issueSavingAction) || (issueSelectedAction === "Corrected amount" && (!issueResolutionDraft.correctedAmount.trim() || !Number.isFinite(Number(issueResolutionDraft.correctedAmount)) || Number(issueResolutionDraft.correctedAmount) <= 0))}
                  className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  {issueSavingAction === issueSelectedAction ? getIssueActionLoadingLabel(issueSelectedAction) : getIssueActionLabel(issueSelectedAction)}
                </button>
                <button
                  type="button"
                  onClick={() => setIssueMoreOptionsOpen((current) => !current)}
                  disabled={Boolean(issueSavingAction)}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  More Options
                </button>
              </div>

              {issueMoreOptionsOpen ? (
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => selectIssueAction("Corrected amount")}
                    disabled={Boolean(issueSavingAction)}
                    className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                      issueSelectedAction === "Corrected amount"
                        ? "border-amber-300 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Correct Amount
                  </button>
                  <button
                    type="button"
                    onClick={() => selectIssueAction("Excluded from payment posting")}
                    disabled={Boolean(issueSavingAction)}
                    className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                      issueSelectedAction === "Excluded from payment posting"
                        ? "border-slate-950 bg-slate-950 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Exclude Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void ignoreIssueForNow();
                    }}
                    disabled={Boolean(issueSavingAction)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    {issueSavingAction === "Ignore for now" ? getIssueActionLoadingLabel("Ignore for now") : "Ignore for now"}
                  </button>
                </div>
              ) : null}

              {issueSelectedAction === "Corrected amount" ? (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <label className="block">
                    <span className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-900">Corrected amount</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={issueResolutionDraft.correctedAmount}
                      onChange={(event) =>
                        setIssueResolutionDraft((current) => ({ ...current, correctedAmount: event.target.value }))
                      }
                      className="mt-2 w-full rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                      placeholder="Enter the corrected amount."
                    />
                    <p className="mt-2 text-xs text-amber-900/80">This field appears only when Correct Amount is selected.</p>
                  </label>
                </div>
              ) : null}

              <label className="mt-4 block">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Reason</span>
                <textarea
                  value={issueResolutionDraft.reason}
                  onChange={(event) => {
                    setIssueReasonTouched(true);
                    setIssueResolutionDraft((current) => ({ ...current, reason: event.target.value }));
                  }}
                  rows={3}
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  placeholder="Reason will auto-fill, but you can edit it."
                />
              </label>

              <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70">
                  Advanced details
                </summary>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <RowDetailsCard label="Source row" value={String(activeIssueRow.sourceRowNumber)} />
                  <RowDetailsCard label="Transaction reference" value={activeIssueRow.normalized.reference || activeIssueRow.raw.reference || "-"} />
                  <RowDetailsCard label="Merchant reference" value={activeIssueRow.normalized.merchantReference || activeIssueRow.raw.merchantReference || "-"} />
                  <RowDetailsCard label="Duplicate key" value={activeIssueRow.duplicateKey} />
                  <RowDetailsCard label="Validation result" value={activeIssueRow.validationResult} />
                  <RowDetailsCard label="Classification" value={activeIssueRow.classification} />
                  <RowDetailsCard label="Warnings" value={activeIssueRow.warningCodes.length ? activeIssueRow.warningCodes.join(", ") : "None"} />
                  <RowDetailsCard label="Audit metadata" value="Reviewer and timestamp will be stored when this issue is saved." />
                </div>
              </details>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeIssueIndex > 0) {
                        openIssueForRow(postingReadiness.unresolvedBlockingRows[activeIssueIndex - 1]);
                      }
                    }}
                    disabled={activeIssueIndex <= 0 || Boolean(issueSavingAction)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeIssueIndex >= 0 && activeIssueIndex < postingReadiness.unresolvedBlockingRows.length - 1) {
                        openIssueForRow(postingReadiness.unresolvedBlockingRows[activeIssueIndex + 1]);
                      }
                    }}
                    disabled={activeIssueIndex < 0 || activeIssueIndex >= postingReadiness.unresolvedBlockingRows.length - 1 || Boolean(issueSavingAction)}
                    className="rounded-2xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    Next
                  </button>
                </div>
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Audit: batch, row, reason, reviewer, and timestamp will be retained.</p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {selectedRow ? (
        <section
          ref={rowDetailsSectionRef}
          tabIndex={-1}
          className="scroll-mt-40 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
          aria-labelledby="daily-row-details-heading"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-700">Row details</p>
              <h3 id="daily-row-details-heading" className="mt-2 text-2xl font-semibold text-slate-950">
                {selectedRow.normalized.name || "Selected transaction"}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Source row {selectedRow.sourceRowNumber} - {selectedRow.normalized.studentId || "-"} - {selectedRow.classification}
              </p>
              <p className="mt-2 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-800">
                Reviewing source row {selectedRow.sourceRowNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRowKey(null)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Close
            </button>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
            <div className="space-y-5">
              <section>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Raw source values</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[
                    ["Student ID", selectedRow.raw.studentId || "-"],
                    ["Name", selectedRow.raw.name || "-"],
                    ["Phone", selectedRow.raw.phone || "-"],
                    ["Payment Status", selectedRow.raw.paymentStatus || "-"],
                    ["Bills", selectedRow.raw.Bills || "-"],
                    ["Grade", selectedRow.raw.grade || "-"],
                    ["Reference", selectedRow.raw.reference || "-"],
                    ["Merchant Reference", selectedRow.raw.merchantReference || "-"],
                    ["Total Amount", selectedRow.raw.totalAmount || "-"],
                    ["Registered On", selectedRow.raw.registeredOn || "-"],
                    ["Paid On", selectedRow.raw.paidOn || "-"],
                  ].map(([label, value]) => (
                    <RowDetailsCard key={label} label={label} value={value} />
                  ))}
                </div>
              </section>

              <section>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Normalized values</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[
                    ["Student ID", selectedRow.normalized.studentId || "-"],
                    ["Name", selectedRow.normalized.name || "-"],
                    ["Phone", selectedRow.normalized.phone || "-"],
                    ["Payment Status", selectedRow.normalized.paymentStatus || "-"],
                    ["Payment Period", selectedRow.normalized.paymentPeriod || "-"],
                    ["Academic Year", selectedRow.normalized.academicYear || "-"],
                    ["Reference", selectedRow.normalized.reference || "-"],
                    ["Merchant Reference", selectedRow.normalized.merchantReference || "-"],
                    ["Amount", selectedRow.normalized.amount === null ? "-" : formatBirr(selectedRow.normalized.amount)],
                    ["Registered On", selectedRow.normalized.registeredOn || "-"],
                    ["Paid On", selectedRow.normalized.paidOn || "-"],
                  ].map(([label, value]) => (
                    <RowDetailsCard key={label} label={label} value={value} />
                  ))}
                </div>
              </section>
            </div>

            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Student matching details</p>
                <div className="mt-3 grid gap-3">
                  <RowDetailsCard label="Student Match Result" value={selectedRow.studentMatchResult} />
                  <RowDetailsCard label="Validation Result" value={selectedRow.validationResult} />
                  <RowDetailsCard label="Duplicate Key" value={selectedRow.duplicateKey} />
                  <RowDetailsCard label="Classification" value={selectedRow.classification} />
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Warnings and audit information</p>
                <div className="mt-3 grid gap-3">
                  <RowDetailsCard label="Warnings" value={selectedRow.warningCodes.length ? selectedRow.warningCodes.join(", ") : "None"} />
                  <RowDetailsCard label="Notes" value={selectedRow.notes.length ? selectedRow.notes.join(" â€¢ ") : "No notes."} />
                  <RowDetailsCard label="Source Row Number" value={String(selectedRow.sourceRowNumber)} />
                  <RowDetailsCard label="Student matched" value={selectedRow.studentMatched ? "Yes" : "No"} />
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Resolution controls</p>
                <p className="mt-2 text-sm text-slate-600">Choose a review state for this row.</p>
                <div className="mt-4 grid gap-2">
                  {(["Reviewed", "Needs Review", "Deferred"] as DailyReviewState[]).map((choice) => {
                    const active = reviewStateLabel === choice;

                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => updateReviewState(choice)}
                        className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                          active
                            ? "border-slate-950 bg-slate-950 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-slate-500">Current selection: {reviewStateLabel}</p>
              </section>
            </div>
          </div>
        </section>
      ) : null}
    </section>
  );
}


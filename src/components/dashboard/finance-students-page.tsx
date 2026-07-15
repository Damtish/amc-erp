"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { formatBirr, formatCount } from "@/lib/format";
import { useFinanceShell } from "@/components/layout/finance-shell-context";
import {
  loadPrototypeFinanceStudentDetailsFromIndexedDb,
  usePrototypeStudentMasterStore,
} from "@/lib/imports/student-master-indexeddb";
import {
  loadPrototypeDailyReceivedPaymentsRecords,
  usePrototypeDailyReceivedPaymentsStore,
} from "@/lib/imports/daily-received-payments-indexeddb";
import {
  buildFinanceStudentExportRows,
  buildFinanceStudentsAuditEvent,
  buildFinanceStudentsExportFileName,
  buildFinanceStudentsFilters,
  buildFinanceStudentsMetadata,
  formatReportTimestamp,
} from "@/lib/exports/finance-students-report";
import { createFinanceStudentsExcelBlob } from "@/lib/exports/export-finance-students-excel";
import { createFinanceStudentsPdfBlob } from "@/lib/exports/export-finance-students-pdf";
import type {
  StudentFinancialClearance,
  StudentPaymentStatus,
} from "@/types/finance-students";
import type { PrototypeFinanceStudentDetail, PrototypeStudentMasterRecordStatus } from "@/types/student-master-posting";
import type { LegacyDailyReceivedPaymentRecord } from "@/types/received-transactions";
import type { SummaryCard } from "@/types/dashboard";

const studentStatusOptions = ["All Student Statuses", "Active", "Inactive", "Pending"];
const studentActionItems = [
  "View Finance Profile",
  "View Monthly Fees",
  "View Payment History",
  "Assign Fee Category",
  "Generate Fee",
  "Submit Correction Request",
] as const;

const exportOptions = [
  { key: "excel", label: "Export to Excel", extension: "xlsx" as const },
  { key: "pdf", label: "Export to PDF", extension: "pdf" as const },
] as const;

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

const paymentStatusTone: Record<StudentPaymentStatus, string> = {
  "Fully Paid": "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Partially Paid": "bg-amber-50 text-amber-800 border-amber-200",
  "Not Paid": "bg-rose-50 text-rose-800 border-rose-200",
  "Pending Verification": "bg-sky-50 text-sky-800 border-sky-200",
  "Not Yet Charged": "bg-slate-50 text-slate-800 border-slate-200",
  "Payment Received": "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Multiple Payments Received": "bg-sky-50 text-sky-800 border-sky-200",
  "Payment Review Required": "bg-amber-50 text-amber-800 border-amber-200",
};

const clearanceTone: Record<StudentFinancialClearance, string> = {
  Active: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Inactive: "bg-rose-50 text-rose-800 border-rose-200",
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
};

const recordStatusTone: Record<PrototypeStudentMasterRecordStatus, string> = {
  Seeded: "bg-slate-50 text-slate-800 border-slate-200",
  Posted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Updated: "bg-amber-50 text-amber-800 border-amber-200",
};

const summaryTone: Record<SummaryCard["tone"], string> = {
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  sky: "border-sky-200 bg-sky-50 text-sky-900",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
  rose: "border-rose-200 bg-rose-50 text-rose-900",
  slate: "border-slate-200 bg-slate-50 text-slate-900",
};

function buildSummaryCards(
  records: Array<{
    financialClearance: StudentFinancialClearance;
    paymentStatus: StudentPaymentStatus;
  }>,
): SummaryCard[] {
  return [
    {
      key: "total-students",
      label: "Total Students",
      value: records.length,
      detail: "",
      tone: "sky",
      drillDownLabel: "View all students",
    },
    {
      key: "financially-active",
      label: "Financially Active",
      value: records.filter((item) => item.financialClearance === "Active").length,
      detail: "",
      tone: "emerald",
      drillDownLabel: "View active students",
    },
    {
      key: "financially-inactive",
      label: "Financially Inactive",
      value: records.filter((item) => item.financialClearance === "Inactive").length,
      detail: "",
      tone: "rose",
      drillDownLabel: "View inactive students",
    },
    {
      key: "clearance-pending",
      label: "Clearance Pending",
      value: records.filter((item) => item.financialClearance === "Pending").length,
      detail: "",
      tone: "amber",
      drillDownLabel: "View pending clearance",
    },
    {
      key: "not-yet-charged",
      label: "Not Yet Charged",
      value: records.filter((item) => item.paymentStatus === "Not Yet Charged").length,
      detail: "",
      tone: "slate",
      drillDownLabel: "View not yet charged",
    },
  ];
}

function matchesFilter(value: string, filter: string) {
  return filter === "All" || filter.startsWith("All ") || value === filter;
}

export function FinanceStudentsPage() {
  const { academicYear, branch } = useFinanceShell();
  const { store: prototypeStudentMasterRuntime } = usePrototypeStudentMasterStore();
  const { store: prototypeDailyReceivedPaymentsRuntime } = usePrototypeDailyReceivedPaymentsStore();
  const [prototypeStudents, setPrototypeStudents] = useState<PrototypeFinanceStudentDetail[]>([]);
  const [dailyPaymentRecords, setDailyPaymentRecords] = useState<LegacyDailyReceivedPaymentRecord[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [program, setProgram] = useState<string>("All Programs");
  const [intakeSection, setIntakeSection] = useState<string>("All Intake/Sections");
  const [studentStatus, setStudentStatus] = useState<string>(studentStatusOptions[0]);
  const [paymentStatus, setPaymentStatus] = useState<string>("All Payment Statuses");
  const [financialClearance, setFinancialClearance] = useState<string>("All Clearance Statuses");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [openActionsStudentId, setOpenActionsStudentId] = useState<string | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [archivedDemoStudentIds, setArchivedDemoStudentIds] = useState<Set<string>>(new Set());
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const pageSize = 25;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedStudentId(null);
        setOpenActionsStudentId(null);
        setIsExportMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    }

    if (!isExportMenuOpen) {
      return undefined;
    }

    window.addEventListener("pointerdown", handlePointerDown);

    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [isExportMenuOpen]);

  useEffect(() => {
    if (!exportMessage) {
      return undefined;
    }

    const timer = window.setTimeout(() => setExportMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [exportMessage]);

  useEffect(() => {
    let cancelled = false;

    async function loadStudents() {
      setStudentsLoading(true);

      try {
        const records = await loadPrototypeFinanceStudentDetailsFromIndexedDb();
        if (cancelled) {
          return;
        }

        setPrototypeStudents(records);
        setStudentsError(null);
      } catch (error) {
        console.warn("Unable to load the Finance Students prototype dataset from IndexedDB.", error);
        if (cancelled) {
          return;
        }

        setPrototypeStudents([]);
        setStudentsError("Finance Students could not be loaded right now.");
      } finally {
        if (!cancelled) {
          setStudentsLoading(false);
        }
      }
    }

    void loadStudents();

    return () => {
      cancelled = true;
    };
  }, [prototypeStudentMasterRuntime.lastUpdatedVersion]);

  useEffect(() => {
    let cancelled = false;

    async function loadPayments() {
      setPaymentsLoading(true);

      try {
        const records = await loadPrototypeDailyReceivedPaymentsRecords();
        if (cancelled) {
          return;
        }

        setDailyPaymentRecords(records);
        setPaymentsError(null);
      } catch (error) {
        console.warn("Unable to load the daily received-payment prototype dataset from IndexedDB.", error);
        if (cancelled) {
          return;
        }

        setDailyPaymentRecords([]);
        setPaymentsError("Daily payment history could not be loaded right now.");
      } finally {
        if (!cancelled) {
          setPaymentsLoading(false);
        }
      }
    }

    void loadPayments();

    return () => {
      cancelled = true;
    };
  }, [prototypeDailyReceivedPaymentsRuntime.lastUpdatedVersion]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem("amc-erp:archived-demo-students");
        if (!raw) {
          setArchivedDemoStudentIds(new Set());
          return;
        }

        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setArchivedDemoStudentIds(new Set(parsed.filter((item): item is string => typeof item === "string")));
        }
      } catch (error) {
        console.warn("Unable to read archived demo student IDs.", error);
        setArchivedDemoStudentIds(new Set());
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const programOptions = useMemo(
    () => ["All Programs", ...new Set(prototypeStudents.map((item) => item.program))],
    [prototypeStudents],
  );
  const intakeOptions = useMemo(
    () => ["All Intake/Sections", ...new Set(prototypeStudents.map((item) => item.intakeSection))],
    [prototypeStudents],
  );
  const paymentStatusOptions = useMemo(
    () => ["All Payment Statuses", ...new Set(prototypeStudents.map((item) => item.paymentStatus))],
    [prototypeStudents],
  );
  const clearanceOptions = useMemo(
    () => ["All Clearance Statuses", ...new Set(prototypeStudents.map((item) => item.financialClearance))],
    [prototypeStudents],
  );

  const paymentSummaryByStudentId = useMemo(() => {
    const map = new Map<string, {
      amountPaid: number;
      hasReviewIssue: boolean;
      latestPaymentDate: string;
      paidPeriods: Set<string>;
      paymentCount: number;
      paymentHistory: LegacyDailyReceivedPaymentRecord[];
    }>();

    for (const record of dailyPaymentRecords) {
      const studentId = record.normalizedStudentId;
      const existing = map.get(studentId) ?? {
        amountPaid: 0,
        hasReviewIssue: false,
        latestPaymentDate: "",
        paidPeriods: new Set<string>(),
        paymentCount: 0,
        paymentHistory: [],
      };

      existing.amountPaid += record.amount;
      existing.hasReviewIssue ||= record.validationResult === "Error" || record.classification !== "New Transaction";
      existing.latestPaymentDate = !existing.latestPaymentDate || record.paidOn > existing.latestPaymentDate ? record.paidOn : existing.latestPaymentDate;
      if (record.paymentPeriod) {
        existing.paidPeriods.add(record.paymentPeriod);
      }
      existing.paymentCount += 1;
      existing.paymentHistory.push(record);
      map.set(studentId, existing);
    }

    return map;
  }, [dailyPaymentRecords]);

  type FinanceStudentDisplayRecord = PrototypeFinanceStudentDetail & {
    displayOrigin: "Committed Student Master" | "Older Prototype/Demo Data" | "Without valid Student Master batch reference";
    latestPaymentDate: string;
    paidPeriods: string[];
    paymentActivityStatus: string;
    paymentCount: number;
    paymentHistory: LegacyDailyReceivedPaymentRecord[];
  };

  const displayStudents = useMemo<FinanceStudentDisplayRecord[]>(() => {
    return prototypeStudents
      .filter((student) => {
        const isArchivedDemo = archivedDemoStudentIds.has(student.normalizedStudentId || student.canonicalStudentId || student.id);
        return !isArchivedDemo;
      })
      .map((student) => {
        const studentId = student.normalizedStudentId || student.canonicalStudentId || student.id;
        const paymentSummary = paymentSummaryByStudentId.get(studentId) ?? null;
        const paymentCount = paymentSummary?.paymentCount ?? 0;
        const amountPaid = paymentSummary ? paymentSummary.amountPaid : student.amountPaid;
        const latestPaymentDate = paymentSummary?.latestPaymentDate ?? "";
        const paidPeriods = paymentSummary ? Array.from(paymentSummary.paidPeriods) : [];
        const paymentActivityStatus =
          paymentSummary && paymentSummary.hasReviewIssue
            ? "Payment Review Required"
            : paymentCount > 1
              ? "Multiple Payments Received"
              : paymentCount === 1
                ? "Payment Received"
                : student.amountDue === 0
                  ? "Not Yet Charged"
                  : student.paymentStatus;

        const origin =
          student.recordStatus === "Posted" && student.studentMasterImportBatch && student.studentMasterImportBatch !== "Seed Student Data"
            ? "Committed Student Master"
            : student.studentMasterImportBatch === "Seed Student Data" || student.recordStatus === "Seeded"
              ? "Older Prototype/Demo Data"
              : "Without valid Student Master batch reference";

        return {
          ...student,
          amountPaid,
          balance: Math.max(student.amountDue - amountPaid, 0),
          displayOrigin: origin,
          latestPaymentDate,
          paidPeriods,
          paymentActivityStatus,
          paymentCount,
          totalPayments: amountPaid,
          paymentStatus: paymentActivityStatus as StudentPaymentStatus,
          paymentHistory: paymentSummary?.paymentHistory ?? [],
        };
      });
  }, [archivedDemoStudentIds, paymentSummaryByStudentId, prototypeStudents]);

  const selectedStudent = useMemo<FinanceStudentDisplayRecord | undefined>(
    () => displayStudents.find((item) => item.id === selectedStudentId),
    [displayStudents, selectedStudentId],
  );

  const scopedStudents = useMemo(() => {
    return displayStudents.filter((student) => {
      const matchesAcademicYear = student.academicYear === academicYear;
      const matchesBranch = branch === "All Branches" || student.branch === branch;

      return matchesAcademicYear && matchesBranch;
    });
  }, [academicYear, branch, displayStudents]);

  const filteredStudents = useMemo(() => {
    const searchQuery = search.toLowerCase().trim();

    return scopedStudents.filter((student) => {
      const searchValue = `${student.id} ${student.canonicalStudentId} ${student.fullName} ${student.phone} ${student.program} ${student.intakeSection} ${student.branch} ${student.legacyFeeCategory} ${student.studentMasterImportBatch} ${student.recordStatus}`
        .toLowerCase()
        .trim();
      const matchesSearch = !searchQuery || searchValue.includes(searchQuery);
      const matchesProgram = matchesFilter(student.program, program);
      const matchesIntake = matchesFilter(student.intakeSection, intakeSection);
      const matchesStudentStatus =
        studentStatus === "All Student Statuses" ||
        (studentStatus === "Active" && student.financialClearance === "Active") ||
        (studentStatus === "Inactive" && student.financialClearance === "Inactive") ||
        (studentStatus === "Pending" && student.financialClearance === "Pending");
      const matchesPayment = matchesFilter(student.paymentStatus, paymentStatus);
      const matchesClearance = matchesFilter(student.financialClearance, financialClearance);

      return (
        matchesSearch &&
        matchesProgram &&
        matchesIntake &&
        matchesStudentStatus &&
        matchesPayment &&
        matchesClearance
      );
    });
  }, [financialClearance, intakeSection, paymentStatus, program, scopedStudents, search, studentStatus]);

  const summaryCards = useMemo(() => buildSummaryCards(filteredStudents), [filteredStudents]);
  const studentOriginDiagnostics = useMemo(() => {
    const rows = prototypeStudents.map((student) => {
      const normalizedStudentId = student.normalizedStudentId || student.canonicalStudentId || student.id;
      const hasValidBatchReference = Boolean(student.studentMasterImportBatch && student.studentMasterImportBatch.startsWith("SMB-"));
      const isDemoData = student.recordStatus === "Seeded" || student.studentMasterImportBatch === "Seed Student Data";
      const origin = hasValidBatchReference
        ? "Committed Student Master"
        : isDemoData
          ? "Older Prototype/Demo Data"
          : "Without valid Student Master batch reference";

      return {
        batch: student.studentMasterImportBatch || "-",
        id: normalizedStudentId,
        isDemoData,
        origin,
      };
    });

    const committedCount = rows.filter((item) => item.origin === "Committed Student Master").length;
    const demoCount = rows.filter((item) => item.origin === "Older Prototype/Demo Data").length;
    const missingBatchCount = rows.filter((item) => item.origin === "Without valid Student Master batch reference").length;

    return {
      committedCount,
      demoCount,
      missingBatchCount,
      rows: rows.slice(0, 8),
    };
  }, [prototypeStudents]);
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const effectiveCurrentPage = Math.min(currentPage, totalPages);
  const pageStartRecord = filteredStudents.length ? (effectiveCurrentPage - 1) * pageSize + 1 : 0;
  const pageEndRecord = Math.min(effectiveCurrentPage * pageSize, filteredStudents.length);
  const pagedStudents = useMemo(() => {
    const startIndex = (effectiveCurrentPage - 1) * pageSize;
    return filteredStudents.slice(startIndex, startIndex + pageSize);
  }, [effectiveCurrentPage, filteredStudents]);

  const exportFilters = useMemo(
    () =>
      buildFinanceStudentsFilters({
        academicYear,
        branch,
        search,
        program,
        intakeSection,
        paymentStatus,
        financialClearance,
        studentStatus,
      }),
    [academicYear, branch, financialClearance, intakeSection, paymentStatus, program, search, studentStatus],
  );

  function handleClearFilters() {
    setSearch("");
    setProgram("All Programs");
    setIntakeSection("All Intake/Sections");
    setStudentStatus(studentStatusOptions[0]);
    setPaymentStatus("All Payment Statuses");
    setFinancialClearance("All Clearance Statuses");
    setCurrentPage(1);
  }

  function handleExport(exportType: (typeof exportOptions)[number]) {
    setIsExportMenuOpen(false);

    if (!filteredStudents.length) {
      setExportMessage("No records available to export.");
      return;
    }

    const rows = buildFinanceStudentExportRows(filteredStudents);
    const generatedAt = formatReportTimestamp(new Date());
    const metadata = buildFinanceStudentsMetadata({
      academicYear,
      branch,
      filters: exportFilters,
      generatedAt,
      recordCount: rows.length,
      rows,
    });
    const auditEvent = buildFinanceStudentsAuditEvent(
      metadata,
      exportType.key === "excel" ? "Excel" : "PDF",
    );
    void auditEvent;

    const blob =
      exportType.extension === "xlsx"
        ? createFinanceStudentsExcelBlob(metadata, rows)
        : createFinanceStudentsPdfBlob(metadata, rows);
    const fileName = buildFinanceStudentsExportFileName(academicYear, branch, exportType.extension);

    try {
      downloadBlob(blob, fileName);
      setExportMessage(`${exportType.label} started for ${formatCount(rows.length)} students.`);
    } catch {
      setExportMessage("Export could not be generated. Please try again.");
    }
  }

  function handleStudentAction(studentId: string, actionLabel: string) {
    setOpenActionsStudentId(null);

    if (actionLabel === "View Finance Profile" || actionLabel === "View Payment History") {
      setSelectedStudentId(studentId);
    }
  }

  function handleArchiveDemoStudent(studentId: string) {
    const nextIds = new Set(archivedDemoStudentIds);
    nextIds.add(studentId);
    setArchivedDemoStudentIds(nextIds);

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("amc-erp:archived-demo-students", JSON.stringify(Array.from(nextIds)));
      } catch (error) {
        console.warn("Unable to archive the prototype demo student record.", error);
      }
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
              Filters
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-950 sm:text-xl">
              Search and finance status
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Showing {formatCount(filteredStudents.length)} of {formatCount(scopedStudents.length)} students
          </p>
        </div>

        <form
          className="mt-4 grid gap-3 xl:grid-cols-5"
          onSubmit={(event) => event.preventDefault()}
        >
          <label className="xl:col-span-2">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Search by Student ID or name
            </span>
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search records"
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            />
          </label>

          <label>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Program
            </span>
            <select
              value={program}
              onChange={(event) => {
                setProgram(event.target.value);
                setCurrentPage(1);
              }}
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {programOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Intake/Section
            </span>
            <select
              value={intakeSection}
              onChange={(event) => {
                setIntakeSection(event.target.value);
                setCurrentPage(1);
              }}
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {intakeOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Payment Status
            </span>
            <select
              value={paymentStatus}
              onChange={(event) => {
                setPaymentStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {paymentStatusOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Financial Clearance
            </span>
            <select
              value={financialClearance}
              onChange={(event) => {
                setFinancialClearance(event.target.value);
                setCurrentPage(1);
              }}
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {clearanceOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="xl:col-span-2">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Student Status
            </span>
            <select
              value={studentStatus}
              onChange={(event) => {
                setStudentStatus(event.target.value);
                setCurrentPage(1);
              }}
              className="mt-2 block w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus-visible:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/50"
            >
              {studentStatusOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col justify-end gap-3 sm:flex-row xl:col-span-3">
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Clear Filters
            </button>
          </div>
        </form>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {summaryCards.map((card) => {
          const value = formatCount(card.value);

          return (
            <button
              key={card.key}
              type="button"
              className={`group flex h-full flex-col rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${summaryTone[card.tone]}`}
              aria-label={card.drillDownLabel}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
                    {value}
                  </p>
                </div>
                <span
                  className="inline-flex rounded-2xl border border-white/70 bg-white/70 px-3 py-1 text-xs font-semibold text-slate-700"
                  aria-hidden="true"
                >
                  {card.label}
                </span>
              </div>
              <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-amber-700">
                {card.drillDownLabel}
                <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
                  &gt;
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {studentOriginDiagnostics.demoCount > 0 || studentOriginDiagnostics.missingBatchCount > 0 ? (
        <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">Development Diagnostic</p>
              <h3 className="mt-2 text-xl font-semibold text-slate-950">Student origin review</h3>
              <p className="mt-1 text-sm text-slate-700">
                Committed Student Master records remain separate from older prototype/demo data and rows without a valid batch reference.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/80 bg-white px-4 py-3 text-sm">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Committed</p>
                <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(studentOriginDiagnostics.committedCount)}</p>
              </div>
              <div className="rounded-2xl border border-white/80 bg-white px-4 py-3 text-sm">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Demo data</p>
                <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(studentOriginDiagnostics.demoCount)}</p>
              </div>
              <div className="rounded-2xl border border-white/80 bg-white px-4 py-3 text-sm">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Missing batch</p>
                <p className="mt-1 text-lg font-semibold text-slate-950">{formatCount(studentOriginDiagnostics.missingBatchCount)}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            {studentOriginDiagnostics.rows.map((student) => (
              <div key={student.id} className="rounded-2xl border border-white/80 bg-white p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{student.id}</p>
                    <p className="mt-1 text-sm text-slate-600">{student.origin}</p>
                    <p className="mt-1 text-xs text-slate-500">{student.batch}</p>
                  </div>
                  {student.isDemoData ? (
                    <button
                      type="button"
                      onClick={() => handleArchiveDemoStudent(student.id)}
                      className="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Archive demo record
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
              Finance student table
            </p>
            <h3 className="mt-2 text-xl font-semibold text-slate-950">Student payment overview</h3>
            <p className="mt-1 text-sm text-slate-500">
              Finance-visible student records for the selected filters.
            </p>
          </div>

          <div className="relative flex flex-wrap items-center gap-3" ref={exportMenuRef}>
            <span className="text-sm text-slate-500">
              {formatCount(filteredStudents.length)} record{filteredStudents.length === 1 ? "" : "s"} ready
            </span>
            <button
              type="button"
              onClick={() => setIsExportMenuOpen((current) => !current)}
              disabled={!filteredStudents.length}
              aria-haspopup="menu"
              aria-expanded={isExportMenuOpen}
              aria-controls="finance-students-export-menu"
              aria-label="Export Finance Students report"
              className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Export Report
            </button>

            {isExportMenuOpen ? (
              <div
                id="finance-students-export-menu"
                role="menu"
                aria-label="Export Finance Students report"
                className="absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
              >
                {exportOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport(option)}
                    disabled={!filteredStudents.length}
                    className="flex w-full items-center rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {exportMessage ? (
          <p
            className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
            role="status"
          >
            {exportMessage}
          </p>
        ) : null}

        {studentsLoading ? (
          <p className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900" role="status">
            Loading Finance Students from IndexedDB...
          </p>
        ) : studentsError ? (
          <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900" role="alert">
            {studentsError}
          </p>
        ) : null}

        {paymentsLoading ? (
          <p className="mt-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900" role="status">
            Loading posted received payments from IndexedDB...
          </p>
        ) : paymentsError ? (
          <p className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900" role="alert">
            {paymentsError}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <p className="text-slate-600">
            Showing {filteredStudents.length ? formatCount(pageStartRecord) : 0}-{formatCount(pageEndRecord)} of {formatCount(filteredStudents.length)} students
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((current) => Math.max(1, current - 1))}
              disabled={effectiveCurrentPage === 1 || studentsLoading}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Previous
            </button>
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
              Page {effectiveCurrentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((current) => Math.min(totalPages, current + 1))}
              disabled={effectiveCurrentPage === totalPages || studentsLoading}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            >
              Next
            </button>
          </div>
        </div>

        <div className="mt-5 hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
          <table className="min-w-[1680px] divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                <th className="px-4 py-3">Canonical Student ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Program</th>
                <th className="px-4 py-3">Intake/Section</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Legacy Fee Category</th>
                <th className="px-4 py-3">Student Master Batch</th>
                <th className="px-4 py-3">Record Status</th>
                <th className="px-4 py-3">Amount Due</th>
                <th className="px-4 py-3">Amount Paid</th>
                <th className="px-4 py-3">Balance</th>
                <th className="px-4 py-3">Payment Status</th>
                <th className="px-4 py-3">Financial Clearance</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {pagedStudents.map((student) => (
                <tr key={student.id} className="text-sm text-slate-700">
                  <td className="px-4 py-4 font-semibold text-slate-900">{student.canonicalStudentId}</td>
                  <td className="px-4 py-4">{student.fullName}</td>
                  <td className="px-4 py-4">{student.phone || "-"}</td>
                  <td className="px-4 py-4">{student.program}</td>
                  <td className="px-4 py-4">{student.intakeSection}</td>
                  <td className="px-4 py-4">{student.branch}</td>
                  <td className="px-4 py-4">{student.legacyFeeCategory}</td>
                  <td className="px-4 py-4">
                    <div className="space-y-1">
                      <span className="block font-medium text-slate-900">{student.studentMasterImportBatch}</span>
                      {student.sourceFilename ? (
                        <span className="block text-xs text-slate-500">
                          {student.sourceFilename}
                          {student.sourceRow ? ` · Row ${student.sourceRow}` : ""}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${recordStatusTone[student.recordStatus]}`}
                    >
                      {student.recordStatus}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-semibold text-slate-900">{formatBirr(student.amountDue)}</td>
                  <td className="px-4 py-4 font-semibold text-slate-900">{formatBirr(student.amountPaid)}</td>
                  <td className="px-4 py-4 font-semibold text-slate-900">{formatBirr(student.balance)}</td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${paymentStatusTone[student.paymentStatus]}`}
                    >
                      {student.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${clearanceTone[student.financialClearance]}`}
                    >
                      {student.financialClearance}
                    </span>
                  </td>
                  <td className="relative px-4 py-4">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenActionsStudentId((current) => (current === student.id ? null : student.id))
                      }
                      aria-haspopup="menu"
                      aria-expanded={openActionsStudentId === student.id}
                      aria-label={`Open actions for ${student.id}`}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      Actions
                      <span aria-hidden="true">v</span>
                    </button>

                    {openActionsStudentId === student.id ? (
                      <div
                        role="menu"
                        aria-label={`Actions for ${student.id}`}
                        className="absolute right-4 top-full z-20 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 text-sm shadow-2xl"
                      >
                        {studentActionItems.map((item) => (
                          <button
                            key={item}
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center rounded-xl px-3 py-2.5 text-left text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                            onClick={() => handleStudentAction(student.id, item)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-4 md:hidden">
          {pagedStudents.map((student) => (
            <article key={student.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-950">{student.canonicalStudentId}</p>
                  <p className="text-xs text-slate-500">{student.fullName}</p>
                  <p className="mt-1 text-xs text-slate-500">{student.phone || "No phone recorded"}</p>
                </div>
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${clearanceTone[student.financialClearance]}`}
                >
                  {student.financialClearance}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Program</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.program}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Intake/Section</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.intakeSection}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Branch</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.branch}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Legacy Fee Category</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.legacyFeeCategory}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Student Master Batch</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.studentMasterImportBatch}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Record Status</dt>
                  <dd className="mt-1">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${recordStatusTone[student.recordStatus]}`}
                    >
                      {student.recordStatus}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount Due</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{formatBirr(student.amountDue)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount Paid</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{formatBirr(student.amountPaid)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Balance</dt>
                  <dd className="mt-1 font-semibold text-slate-900">{formatBirr(student.balance)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Payment Status</dt>
                  <dd className="mt-1 font-medium text-slate-900">{student.paymentStatus}</dd>
                </div>
              </dl>

              <div className="relative mt-4">
                <button
                  type="button"
                  onClick={() =>
                    setOpenActionsStudentId((current) => (current === student.id ? null : student.id))
                  }
                  aria-haspopup="menu"
                  aria-expanded={openActionsStudentId === student.id}
                  aria-label={`Open actions for ${student.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Actions
                  <span aria-hidden="true">v</span>
                </button>

                {openActionsStudentId === student.id ? (
                  <div
                    role="menu"
                    aria-label={`Actions for ${student.id}`}
                    className="absolute left-0 top-full z-20 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 text-sm shadow-2xl"
                  >
                    {studentActionItems.map((item) => (
                      <button
                        key={item}
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center rounded-xl px-3 py-2.5 text-left text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                        onClick={() => handleStudentAction(student.id, item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      {selectedStudent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="presentation"
          onClick={() => setSelectedStudentId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Finance profile"
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Finance profile
                </p>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">{selectedStudent.fullName}</h3>
                <p className="mt-1 text-sm text-slate-500">{selectedStudent.canonicalStudentId}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${recordStatusTone[selectedStudent.recordStatus]}`}
                  >
                    {selectedStudent.recordStatus}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                    {selectedStudent.studentMasterImportBatch}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="lg:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Student information
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Canonical Student ID</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.canonicalStudentId}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Phone</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.phone || "-"}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Program</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.program}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Intake/Section</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.intakeSection}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Branch</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.branch}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Legacy Fee Category</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.legacyFeeCategory}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Student Master batch</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.studentMasterImportBatch}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Record status</p>
                <p className="mt-1">
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${recordStatusTone[selectedStudent.recordStatus]}`}
                  >
                    {selectedStudent.recordStatus}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                  Financial-clearance status
                </p>
                <p className="mt-1 font-semibold text-slate-950">{selectedStudent.financialClearance}</p>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                Account summary
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total charges</p>
                  <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.totalCharges)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total payments</p>
                  <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.totalPayments)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Penalties</p>
                  <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.penalties)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Waivers</p>
                  <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.waivers)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                    Outstanding balance
                  </p>
                  <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.balance)}</p>
                </div>
              </div>

              <div className="mt-6">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                      Payment history
                    </p>
                    <h4 className="mt-2 text-lg font-semibold text-slate-950">
                      Posted received payments for this student
                    </h4>
                  </div>
                  <span className="text-sm text-slate-500">
                    {selectedStudent.paymentActivityStatus}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount paid</p>
                    <p className="mt-1 font-semibold text-slate-950">{formatBirr(selectedStudent.amountPaid)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Latest payment date</p>
                    <p className="mt-1 font-semibold text-slate-950">{selectedStudent.latestPaymentDate || "-"}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Number of payments</p>
                    <p className="mt-1 font-semibold text-slate-950">{formatCount(selectedStudent.paymentCount)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Paid periods</p>
                    <p className="mt-1 font-semibold text-slate-950">
                      {selectedStudent.paidPeriods.length ? selectedStudent.paidPeriods.join(", ") : "-"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
                  {selectedStudent.paymentHistory.length ? (
                    <table className="min-w-[980px] divide-y divide-slate-200">
                      <thead className="bg-slate-50">
                        <tr className="text-left text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                          <th className="px-4 py-3">Paid Date</th>
                          <th className="px-4 py-3">Payment Period</th>
                          <th className="px-4 py-3">Academic Year</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Transaction Reference</th>
                          <th className="px-4 py-3">Merchant Reference</th>
                          <th className="px-4 py-3">Source Batch</th>
                          <th className="px-4 py-3">Posting Status</th>
                          <th className="px-4 py-3">Raw Status</th>
                          <th className="px-4 py-3">Normalized Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {selectedStudent.paymentHistory.map((payment) => (
                          <tr key={`${payment.batchId}:${payment.sourceRow}`} className="text-sm text-slate-700">
                            <td className="px-4 py-4">{payment.paidOn}</td>
                            <td className="px-4 py-4">{payment.paymentPeriod}</td>
                            <td className="px-4 py-4">{payment.normalized.academicYear}</td>
                            <td className="px-4 py-4 font-semibold text-slate-900">{formatBirr(payment.amount)}</td>
                            <td className="px-4 py-4 font-mono text-xs text-slate-700">{payment.transactionReference || "-"}</td>
                            <td className="px-4 py-4 font-mono text-xs text-slate-700">{payment.merchantReference || "-"}</td>
                            <td className="px-4 py-4">{payment.batchId}</td>
                            <td className="px-4 py-4">{payment.postingStatus}</td>
                            <td className="px-4 py-4">{payment.rawPaymentStatus || "-"}</td>
                            <td className="px-4 py-4">{payment.normalizedPaymentStatus || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="bg-white px-4 py-6 text-sm text-slate-600">
                      No posted received payments have been recorded for this student yet.
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                      Monthly ledger
                    </p>
                    <h4 className="mt-2 text-lg font-semibold text-slate-950">
                      Financial history for the selected student
                    </h4>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
                  {selectedStudent.ledger.length ? (
                    <table className="min-w-[980px] divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                        <th className="px-4 py-3">Academic Year</th>
                        <th className="px-4 py-3">Ethiopian Period</th>
                        <th className="px-4 py-3">Base Fee</th>
                        <th className="px-4 py-3">Penalty</th>
                        <th className="px-4 py-3">Waiver</th>
                        <th className="px-4 py-3">Total Due</th>
                        <th className="px-4 py-3">Paid Amount</th>
                        <th className="px-4 py-3">Balance</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Paid Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {selectedStudent.ledger.map((entry) => (
                        <tr key={`${entry.academicYear}-${entry.period}`} className="text-sm text-slate-700">
                          <td className="px-4 py-4">{entry.academicYear}</td>
                          <td className="px-4 py-4">{entry.period}</td>
                          <td className="px-4 py-4">{formatBirr(entry.baseFee)}</td>
                          <td className="px-4 py-4">{formatBirr(entry.penalty)}</td>
                          <td className="px-4 py-4">{formatBirr(entry.waiver)}</td>
                          <td className="px-4 py-4 font-semibold text-slate-900">
                            {formatBirr(entry.totalDue)}
                          </td>
                          <td className="px-4 py-4 font-semibold text-slate-900">
                            {formatBirr(entry.paidAmount)}
                          </td>
                          <td className="px-4 py-4 font-semibold text-slate-900">
                            {formatBirr(entry.balance)}
                          </td>
                          <td className="px-4 py-4">{entry.status}</td>
                          <td className="px-4 py-4">{entry.paidDate}</td>
                        </tr>
                        ))}
                    </tbody>
                    </table>
                  ) : (
                    <div className="bg-white px-4 py-6 text-sm text-slate-600">
                      No monthly ledger entries are available yet for this prototype record.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

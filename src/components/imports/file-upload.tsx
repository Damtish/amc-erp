"use client";

import { useRef, useState } from "react";

import { formatDetectedWorkbookKind } from "@/lib/imports/detect-workbook-format";
import type { ImportFileInfo } from "@/types/imports";

type PendingFileInfo = {
  fileName: string;
  fileSize: number;
} | null;

type FileUploadProps = {
  fileInfo: ImportFileInfo | null;
  isProcessing: boolean;
  maxFileSizeLabel: string;
  statusLabel?: string;
  statusTone?: "emerald" | "amber" | "rose" | "slate";
  onDownloadTemplate: () => void;
  onFileSelected: (file: File) => void;
  onRemoveFile: () => void;
  pendingFileInfo?: PendingFileInfo;
};

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(new Date(value));
}

function UploadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-8 w-8 text-amber-700"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 animate-spin text-amber-700"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M21 12a9 9 0 1 1-6.29-8.58" strokeLinecap="round" />
    </svg>
  );
}

export function FileUpload({
  fileInfo,
  isProcessing,
  maxFileSizeLabel,
  statusLabel,
  statusTone = "emerald",
  onDownloadTemplate,
  onFileSelected,
  onRemoveFile,
  pendingFileInfo,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function handleFiles(files: FileList | null) {
    const nextFile = files?.[0];

    if (nextFile) {
      onFileSelected(nextFile);
    }
  }

  function openFileDialog() {
    inputRef.current?.click();
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="upload-source-file-heading">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <p
              id="upload-source-file-heading"
              className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700"
            >
              Upload Source File
            </p>
            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              Finance Access Only
            </span>
          </div>
          <h3 className="mt-2 text-xl font-semibold text-slate-950">Upload approved source data for validation and reconciliation.</h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Upload an approved Excel or CSV file for validation and reconciliation.
          </p>
          <p className="mt-2 text-xs text-slate-500">Registrar users cannot access Finance imports.</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={openFileDialog}
            className="inline-flex min-w-[11rem] items-center justify-center rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
          >
            {isProcessing ? "Reading File..." : "Browse Files"}
          </button>
          <button
            type="button"
            onClick={onDownloadTemplate}
            className="inline-flex min-w-[11rem] items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
          >
            Download Expected Template
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            className="hidden"
            aria-label="Browse source file"
            onChange={(event) => handleFiles(event.target.files)}
          />
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop a file here or browse"
          className={`group relative overflow-hidden rounded-3xl border-2 border-dashed p-5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
            isDragging ? "border-amber-300 bg-amber-50/70" : "border-slate-200 bg-slate-50/80 hover:border-slate-300 hover:bg-slate-50"
          }`}
          onClick={openFileDialog}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openFileDialog();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            handleFiles(event.dataTransfer.files);
          }}
        >
          {isProcessing && pendingFileInfo ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full border border-amber-100 bg-white p-2 shadow-sm">
                  <SpinnerIcon />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950">{pendingFileInfo.fileName}</p>
                  <p className="mt-1 text-sm text-slate-600">{formatFileSize(pendingFileInfo.fileSize)}</p>
                </div>
              </div>
              <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Parsing status</p>
                <p className="mt-1 font-semibold text-slate-950">Reading workbook</p>
                <p className="mt-1 text-sm text-slate-600">Detecting workbook structure and preparing validation.</p>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full w-1/2 rounded-full bg-amber-500" />
              </div>
            </div>
          ) : fileInfo ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">{fileInfo.fileName}</p>
                  <p className="mt-1 text-sm text-slate-600">{formatFileSize(fileInfo.fileSize)}</p>
                </div>
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                    statusTone === "rose"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : statusTone === "amber"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : statusTone === "slate"
                          ? "border-slate-200 bg-slate-50 text-slate-700"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {statusLabel ?? (fileInfo.importProfile === "Unknown Import Format" ? "Manual review required" : "Ready for review")}
                </span>
              </div>

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm">
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Detected workbook format</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{formatDetectedWorkbookKind(fileInfo.detectedFormat)}</dd>
                </div>
                <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm">
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Import profile</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{fileInfo.importProfile}</dd>
                </div>
                <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm">
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Worksheet count</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{fileInfo.worksheetNames.length}</dd>
                </div>
                <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-sm">
                  <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Selected time</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{formatUploadTimestamp(fileInfo.uploadTimestamp)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openFileDialog();
                  }}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Replace File
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onRemoveFile();
                  }}
                  className="inline-flex items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/70"
                >
                  Remove File
                </button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[15rem] flex-col items-center justify-center gap-4 text-center">
              <div className="inline-flex rounded-full border border-amber-100 bg-white p-3 shadow-sm">
                <UploadIcon />
              </div>
              <div className="max-w-xl space-y-2">
                <p className="text-lg font-semibold text-slate-950">Drop a file here or browse</p>
                <p className="text-sm leading-6 text-slate-600">
                  Accepted formats: XLSX, XLS, CSV. Maximum size: {maxFileSizeLabel}.
                </p>
                <p className="text-xs text-slate-500">The selected file will be validated before any Finance submission is allowed.</p>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-950">Accepted formats</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">XLSX</span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">XLS</span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">CSV</span>
          </div>
          <p className="mt-4 text-sm text-slate-600">Maximum size: {maxFileSizeLabel}</p>
          <p className="mt-2 text-sm text-slate-600">The importer preserves raw values, detects workbook structure, and prepares the file for review.</p>
        </div>
      </div>
    </section>
  );
}

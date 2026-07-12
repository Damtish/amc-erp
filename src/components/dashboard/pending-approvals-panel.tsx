"use client";

import { useState } from "react";

import type { PendingApproval } from "@/types/dashboard";

type PendingApprovalsPanelProps = {
  items: PendingApproval[];
};

export function PendingApprovalsPanel({ items }: PendingApprovalsPanelProps) {
  const [selectedRequest, setSelectedRequest] = useState<PendingApproval | null>(null);

  return (
    <section className="self-start rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
        Pending approvals
      </p>
      <h2 className="mt-2 text-xl font-semibold text-slate-950">
        Requests requiring executive approval
      </h2>

      {!items.length ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
          No approval requests are waiting right now.
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {items.map((item) => (
            <article
              key={`${item.studentId}-${item.requestType}`}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-950">{item.requestType}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.studentId}</p>
                </div>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  {item.currentStatus}
                </span>
              </div>

              <div className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Requested by</p>
                  <p className="mt-1 font-medium text-slate-900">{item.requestedBy}</p>
                </div>
                <div className="flex items-end sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedRequest(item)}
                    className="inline-flex rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  >
                    View Request
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Submitted</p>
                  <p className="mt-1 font-medium text-slate-900">{item.submittedAt}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                    Approval authority
                  </p>
                  <p className="mt-1 font-medium text-slate-900">{item.approvalAuthority}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {selectedRequest ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="presentation"
          onClick={() => setSelectedRequest(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Executive approval request details"
            className="w-full max-w-3xl rounded-[1.75rem] border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
                  Executive approval request
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">
                  {selectedRequest.requestType}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                Close
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Student ID</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedRequest.studentId}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Requested by</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedRequest.requestedBy}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Submitted</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedRequest.submittedAt}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Current status</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedRequest.currentStatus}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                  Approval authority
                </p>
                <p className="mt-1 font-semibold text-slate-950">
                  {selectedRequest.approvalAuthority}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Executive response</p>
                <p className="mt-1 font-semibold text-slate-950">{selectedRequest.executiveResponse}</p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Reason</p>
                <p className="mt-2 text-sm leading-6 text-slate-700">{selectedRequest.reason}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Evidence</p>
                <p className="mt-2 text-sm leading-6 text-slate-700">{selectedRequest.evidence}</p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

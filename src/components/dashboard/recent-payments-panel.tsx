import { formatBirr } from "@/lib/format";
import type { RecentPayment } from "@/types/dashboard";

type RecentPaymentsPanelProps = {
  items: RecentPayment[];
};

const statusStyles: Record<RecentPayment["tone"], string> = {
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  sky: "border-sky-200 bg-sky-50 text-sky-800",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  slate: "border-slate-200 bg-slate-50 text-slate-800",
};

export function RecentPaymentsPanel({ items }: RecentPaymentsPanelProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
            Recent payments
          </p>
          <h2 className="mt-2 text-xl font-semibold text-slate-950">Latest activity</h2>
        </div>
      </div>

      {!items.length ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
          No recent payments are available yet.
        </div>
      ) : (
        <>
          <div className="mt-5 hidden overflow-hidden rounded-2xl border border-slate-200 md:block">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Payment Period</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {items.map((item) => (
                  <tr key={`${item.studentId}-${item.date}`} className="text-sm text-slate-700">
                    <td className="px-4 py-4 font-medium text-slate-900">{item.date}</td>
                    <td className="px-4 py-4">{item.studentId}</td>
                    <td className="px-4 py-4">{item.student}</td>
                    <td className="px-4 py-4">{item.paymentPeriod}</td>
                    <td className="px-4 py-4 font-semibold text-slate-900">
                      {formatBirr(item.amount)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusStyles[item.tone]}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-3 md:hidden">
            {items.map((item) => (
              <article
                key={`${item.studentId}-${item.date}`}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{item.student}</p>
                    <p className="text-xs text-slate-500">
                      {item.studentId} | {item.date}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusStyles[item.tone]}`}
                  >
                    {item.status}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Period</dt>
                    <dd className="mt-1 font-medium text-slate-900">{item.paymentPeriod}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-[0.2em] text-slate-500">Amount</dt>
                    <dd className="mt-1 font-semibold text-slate-900">{formatBirr(item.amount)}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  className="mt-4 inline-flex rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  Open
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

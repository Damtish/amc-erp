import type { FinancialAttentionItem } from "@/types/dashboard";

type FinancialAttentionPanelProps = {
  items: FinancialAttentionItem[];
};

const toneStyles: Record<FinancialAttentionItem["tone"], string> = {
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  sky: "border-sky-200 bg-sky-50 text-sky-800",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  slate: "border-slate-200 bg-slate-50 text-slate-800",
};

export function FinancialAttentionPanel({ items }: FinancialAttentionPanelProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
        Financial attention
      </p>
      <h2 className="mt-2 text-xl font-semibold text-slate-950">Items needing review</h2>

      {!items.length ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
          Financial attention items will appear here when demo data is available.
        </div>
      ) : (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              aria-label={item.label}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-950">{item.label}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{item.detail}</p>
                </div>
                <span
                  className={`inline-flex rounded-2xl border px-3 py-1 text-xs font-semibold ${toneStyles[item.tone]}`}
                  aria-hidden="true"
                >
                  {item.count}
                </span>
              </div>
              <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-amber-700">
                View details
                <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
                  →
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

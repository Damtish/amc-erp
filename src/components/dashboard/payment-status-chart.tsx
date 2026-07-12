import type { PaymentStatusSlice } from "@/types/dashboard";
import { formatCount } from "@/lib/format";

type PaymentStatusChartProps = {
  data: PaymentStatusSlice[];
};

const toneStyles: Record<PaymentStatusSlice["tone"], string> = {
  amber: "bg-amber-400",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
};

export function PaymentStatusChart({ data }: PaymentStatusChartProps) {
  if (!data.length) {
    return (
      <section className="h-full rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-600">Payment status visualization will appear here.</p>
      </section>
    );
  }

  const total = data.reduce((sum, item) => sum + item.count, 0);
  const conicSegments = data
    .map((item, index) => {
      const start = data.slice(0, index).reduce((sum, current) => sum + (current.count / total) * 100, 0);
      const end = start + (item.count / total) * 100;
      const color = item.tone === "amber"
        ? "#f59e0b"
        : item.tone === "sky"
          ? "#0ea5e9"
          : item.tone === "emerald"
            ? "#10b981"
            : item.tone === "rose"
              ? "#f43f5e"
              : "#64748b";

      return `${color} ${start}% ${end}%`;
    })
    .join(", ");

  return (
    <section className="h-full rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-700">
        Payment status
      </p>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(240px,260px)_minmax(0,1fr)] lg:items-center lg:gap-6">
        <div className="relative mx-auto flex w-full max-w-[280px] items-center justify-center">
          <div className="relative aspect-square w-full max-w-[248px]">
            <div
              className="absolute inset-0 rounded-full"
              style={{ background: `conic-gradient(${conicSegments})` }}
              aria-hidden="true"
            />
            <div className="absolute inset-[13%] rounded-full border border-slate-200 bg-white shadow-[inset_0_1px_0_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]" />
            <div className="absolute inset-[13%] flex items-center justify-center">
              <div className="text-center">
                <p className="text-sm font-medium text-slate-500">Students</p>
                <p className="mt-1 text-4xl font-semibold text-slate-950">
                  {formatCount(total)}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500">Total tracked</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 self-stretch">
          {data.map((item) => (
            <button
              key={item.label}
              type="button"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3.5 text-left transition hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              aria-label={`${item.label}: ${formatCount(item.count)} students`}
            >
              <span
                className={`h-3.5 w-3.5 shrink-0 rounded-full shadow-sm ring-1 ring-white/80 ${toneStyles[item.tone]}`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 text-sm font-medium text-slate-900">{item.label}</span>
              <span className="shrink-0 text-sm font-semibold text-slate-700">{formatCount(item.count)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

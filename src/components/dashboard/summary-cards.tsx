import { formatCount, formatBirr } from "@/lib/format";
import type { SummaryCard } from "@/types/dashboard";

type SummaryCardsProps = {
  cards: SummaryCard[];
};

const toneStyles: Record<SummaryCard["tone"], string> = {
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  sky: "border-sky-200 bg-sky-50 text-sky-900",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
  rose: "border-rose-200 bg-rose-50 text-rose-900",
  slate: "border-slate-200 bg-slate-50 text-slate-900",
};

export function SummaryCards({ cards }: SummaryCardsProps) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const value = card.suffix ? formatBirr(card.value) : formatCount(card.value);

        return (
          <button
            key={card.key}
            type="button"
            className="group flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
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
                className={`inline-flex rounded-2xl border px-3 py-1 text-xs font-semibold ${toneStyles[card.tone]}`}
                aria-hidden="true"
              >
                {card.suffix ?? "Count"}
              </span>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">{card.detail}</p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-amber-700">
              {card.drillDownLabel}
              <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
                →
              </span>
            </span>
          </button>
        );
      })}
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";

import { formatBirr } from "@/lib/format";
import type { MonthlyCollectionPoint } from "@/types/dashboard";

type MonthlyCollectionChartProps = {
  data: MonthlyCollectionPoint[];
};

type MonthlyCollectionSummary = MonthlyCollectionPoint & {
  difference: number;
  percentage: number;
};

const chartWidth = 760;
const chartHeight = 340;
const margin = {
  top: 24,
  right: 24,
  bottom: 72,
  left: 52,
};

const chartMaximumStep = 500_000;
const tickValues = [0, 1, 2, 3, 4, 5].map((step) => step * 1_000_000);
const monthShortLabels: Record<string, string> = {
  Meskerem: "Mes",
  Tikimt: "Tik",
  Hidar: "Hid",
  Tahisas: "Tah",
  Tir: "Tir",
  Yekatit: "Yek",
  Megabit: "Meg",
  Miyaziya: "Miy",
  Ginbot: "Gin",
  Sene: "Sen",
  Hamle: "Ham",
  Nehase: "Neh",
};

function formatAxisTick(value: number) {
  return value === 0 ? "0" : `${value / 1_000_000}M`;
}

function formatCollectionRate(value: number) {
  return `${value.toFixed(1)}%`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getChartMaximum(values: number[]) {
  const maxValue = Math.max(...values, 0);
  return Math.max(Math.ceil(maxValue / chartMaximumStep) * chartMaximumStep, 5_000_000);
}

function getBarHeight(value: number, chartMaximum: number, availableChartHeight: number) {
  return (value / chartMaximum) * availableChartHeight;
}

export function MonthlyCollectionChart({ data }: MonthlyCollectionChartProps) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  const summaries = useMemo<MonthlyCollectionSummary[]>(
    () =>
      data.map((point) => {
        const difference = Math.max(point.expected - point.collected, 0);
        const percentage = point.expected > 0 ? (point.collected / point.expected) * 100 : 0;

        return {
          ...point,
          difference,
          percentage,
        };
      }),
    [data],
  );

  const annualTotals = useMemo(() => {
    const expected = summaries.reduce((sum, item) => sum + item.expected, 0);
    const collected = summaries.reduce((sum, item) => sum + item.collected, 0);
    const outstanding = Math.max(expected - collected, 0);

    return {
      expected,
      collected,
      outstanding,
      rate: expected > 0 ? (collected / expected) * 100 : 0,
    };
  }, [summaries]);

  const chartMaximum = useMemo(
    () => getChartMaximum(data.flatMap((point) => [point.expected, point.collected])),
    [data],
  );

  const plotWidth = chartWidth - margin.left - margin.right;
  const plotHeight = chartHeight - margin.top - margin.bottom;
  const groupWidth = plotWidth / summaries.length;
  const barWidth = Math.max(18, Math.min(24, groupWidth * 0.38));
  const baselineY = margin.top + plotHeight;

  const chartPoints = summaries.map((point, index) => {
    const groupCenter = margin.left + groupWidth * index + groupWidth / 2;
    const collectedHeight = getBarHeight(point.collected, chartMaximum, plotHeight);
    const expectedY = baselineY - getBarHeight(point.expected, chartMaximum, plotHeight);
    const collectedY = baselineY - collectedHeight;
    const barLeft = groupCenter - barWidth / 2;

    return {
      ...point,
      index,
      groupCenter,
      expectedY,
      collectedY,
      collectedHeight,
      barLeft,
    };
  });

  const activeMonth = hoveredMonth ?? selectedMonth;
  const activeSummary = activeMonth
    ? chartPoints.find((item) => item.month === activeMonth) ?? null
    : null;

  if (!summaries.length) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-600">Monthly collection data will appear here.</p>
      </section>
    );
  }

  const expectedPath = chartPoints
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.groupCenter} ${point.expectedY}`)
    .join(" ");

  const tooltipWidth = 220;
  const tooltipHeight = 162;
  const activePoint = activeSummary ?? chartPoints[0];
  const tooltipLeft = activeSummary
    ? clamp(activePoint.groupCenter - tooltipWidth / 2, margin.left, chartWidth - margin.right - tooltipWidth)
    : margin.left;
  const tooltipTop = activeSummary
    ? clamp(activePoint.expectedY - tooltipHeight - 16, margin.top + 8, chartHeight - tooltipHeight - 16)
    : margin.top;
  const groupWidthPercent = 100 / summaries.length;
  const tooltipLeftPercent = `${(tooltipLeft / chartWidth) * 100}%`;
  const tooltipTopPercent = `${(tooltipTop / chartHeight) * 100}%`;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-700">
            Monthly collection comparison
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-slate-950">Expected vs collected</h2>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" aria-hidden="true" />
              Collected bar
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
              <span className="h-0.5 w-4 rounded-full bg-amber-400" aria-hidden="true" />
              Expected line
            </span>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            A single annual chart compares the collected amount against the expected amount for
            every Ethiopian month.
          </p>
        </div>

        <p className="text-xs font-medium uppercase tracking-[0.28em] text-slate-500">
          Amount in ETB
        </p>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
            Total Expected
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatBirr(annualTotals.expected)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
            Total Collected
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatBirr(annualTotals.collected)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
            Outstanding
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatBirr(annualTotals.outstanding)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
            Collection Rate
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatCollectionRate(annualTotals.rate)}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 shadow-inner">
        <div className="overflow-x-auto">
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="block h-[340px] w-full overflow-visible"
              role="img"
              aria-labelledby="monthly-collection-title monthly-collection-desc"
            >
              <title id="monthly-collection-title">Expected versus collected monthly revenue</title>
              <desc id="monthly-collection-desc">
                Combination chart for Ethiopian months comparing collected bars against the
                expected line.
              </desc>

              <g aria-hidden="true">
                {tickValues.map((tick) => {
                  const y = margin.top + plotHeight - (tick / chartMaximum) * plotHeight;

                  return (
                    <g key={tick}>
                      <line
                        x1={margin.left}
                        x2={chartWidth - margin.right}
                        y1={y}
                        y2={y}
                        className="stroke-slate-200"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={margin.left - 10}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-500 text-[11px] font-semibold"
                      >
                        {formatAxisTick(tick)}
                      </text>
                    </g>
                  );
                })}

                <line
                  x1={margin.left}
                  x2={chartWidth - margin.right}
                  y1={baselineY}
                  y2={baselineY}
                  className="stroke-slate-300"
                  strokeWidth="1.25"
                />

                <path
                  d={expectedPath}
                  fill="none"
                  className="stroke-amber-400"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {chartPoints.map((point) => (
                  <circle
                    key={point.month}
                    cx={point.groupCenter}
                    cy={point.expectedY}
                    r="4.4"
                    className="fill-white stroke-amber-400"
                    strokeWidth="2.2"
                  />
                ))}

                {chartPoints.map((point) => {
                  const selected = activePoint.month === point.month;

                  return (
                    <g key={point.month}>
                      <rect
                        x={point.barLeft}
                        y={point.collectedY}
                        width={barWidth}
                        height={point.collectedHeight}
                        rx="8"
                        className={selected ? "fill-sky-500 stroke-sky-700" : "fill-sky-500 stroke-sky-600/70"}
                        strokeWidth={selected ? 1.6 : 1.05}
                      />

                      <line
                        x1={point.groupCenter - 18}
                        x2={point.groupCenter + 18}
                        y1={baselineY + 10}
                        y2={baselineY + 10}
                        className={selected ? "stroke-amber-400" : "stroke-transparent"}
                        strokeWidth="3"
                        strokeLinecap="round"
                        aria-hidden="true"
                      />

                      <text
                        x={point.groupCenter}
                        y={baselineY + 30}
                        textAnchor="middle"
                        className={selected ? "fill-amber-700 text-[11px] font-semibold" : "fill-slate-600 text-[11px] font-semibold"}
                      >
                        {monthShortLabels[point.month]}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>

            {chartPoints.map((point) => {
              const isActive = activePoint.month === point.month;

              return (
                <button
                  key={point.month}
                  type="button"
                  onMouseEnter={() => setHoveredMonth(point.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  onFocus={() => setHoveredMonth(point.month)}
                  onBlur={() => setHoveredMonth(null)}
                  onClick={() =>
                    setSelectedMonth((current) => (current === point.month ? null : point.month))
                  }
                  className="absolute inset-y-0 rounded-xl bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                  style={{
                    left: `${point.index * groupWidthPercent}%`,
                    width: `${groupWidthPercent}%`,
                  }}
                  aria-label={`${point.month}: expected ${formatBirr(point.expected)}; collected ${formatBirr(point.collected)}; collection rate ${formatCollectionRate(point.percentage)}.`}
                  aria-describedby={isActive ? "monthly-collection-tooltip" : undefined}
                  aria-pressed={isActive}
                >
                  <span className="sr-only">
                    {point.month}: expected {formatBirr(point.expected)}, collected{" "}
                    {formatBirr(point.collected)}, outstanding {formatBirr(point.difference)},
                    collection rate {formatCollectionRate(point.percentage)}.
                  </span>
                </button>
              );
            })}

            {activeSummary ? (
              <div
                id="monthly-collection-tooltip"
                role="tooltip"
                className="pointer-events-none absolute z-20 w-[220px] rounded-2xl border border-slate-200 bg-white/95 p-3 text-left shadow-xl backdrop-blur"
                style={{
                  left: tooltipLeftPercent,
                  top: tooltipTopPercent,
                }}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-700">
                  {activeSummary.month}
                </p>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Expected</dt>
                    <dd className="font-semibold text-slate-950">
                      {formatBirr(activeSummary.expected)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Collected</dt>
                    <dd className="font-semibold text-slate-950">
                      {formatBirr(activeSummary.collected)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Outstanding</dt>
                    <dd className="font-semibold text-slate-950">
                      {formatBirr(activeSummary.difference)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Collection rate</dt>
                    <dd className="font-semibold text-slate-950">
                      {formatCollectionRate(activeSummary.percentage)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </div>
        </div>

        <p className="mt-3 text-xs leading-5 text-slate-500">
          Desktop shows all 12 months at once. Smaller screens may scroll the chart area
          horizontally if needed, without affecting the page layout.
        </p>
      </div>

      <div className="sr-only">
        <table>
          <caption>Monthly collection summary for all Ethiopian months</caption>
          <thead>
            <tr>
              <th>Month</th>
              <th>Expected amount</th>
              <th>Collected amount</th>
              <th>Difference</th>
              <th>Collection percentage</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((point) => (
              <tr key={point.month}>
                <td>{point.month}</td>
                <td>{formatBirr(point.expected)}</td>
                <td>{formatBirr(point.collected)}</td>
                <td>{formatBirr(point.difference)}</td>
                <td>{formatCollectionRate(point.percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

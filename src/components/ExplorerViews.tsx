"use client";

import { Activity, Flame, ShieldCheck, Target, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { InsightsResponse } from "@/lib/insights";

const TREND_ROW_OPTIONS = [10, 50, 100, 200, 500] as const;
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const ROW_HEIGHT = 40;

export function TrendsView({
  insights,
  loading,
  trendLimit,
  onTrendLimitChange,
}: {
  insights: InsightsResponse | null;
  loading: boolean;
  trendLimit: number;
  onTrendLimitChange: (limit: number) => void;
}) {
  if (loading && !insights) {
    return (
      <div className="space-y-3 p-5">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="py-12 text-center text-xs text-muted-foreground">
        Unable to load trend data.
      </div>
    );
  }

  const { rows, digitStats } = insights.trends;
  const svgHeight = rows.length * ROW_HEIGHT;
  const polyPoints = rows
    .map((r, i) => `${r.number * 100 + 50},${i * ROW_HEIGHT + ROW_HEIGHT / 2}`)
    .join(" ");

  return (
    <div className="divide-y divide-white/10">
      {/* Window Selector + Statistic Summary */}
      <div className="p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-white" />
            <span className="font-mono text-xs font-medium text-white">
              Statistic (last {rows.length} Periods)
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-black p-0.5">
            {TREND_ROW_OPTIONS.map((opt) => (
              <Button
                key={opt}
                variant={trendLimit === opt ? "default" : "ghost"}
                size="xs"
                onClick={() => onTrendLimitChange(opt)}
                disabled={loading}
                className="cursor-pointer font-mono text-xs"
              >
                {opt}
              </Button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/60">
          <table className="w-full min-w-[600px] border-collapse text-center font-mono text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03]">
                <th className="px-3 py-2.5 text-left text-[11px] font-medium text-muted-foreground">
                  Winning Numbers
                </th>
                {DIGITS.map((d) => (
                  <th key={d} className="px-1.5 py-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/30 text-[11px] font-semibold text-white">
                      {d}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              <tr>
                <td className="px-3 py-2 text-left text-[11px] text-muted-foreground">
                  Missing
                </td>
                {digitStats.map((s) => (
                  <td key={s.digit} className="px-1.5 py-2 text-zinc-300">
                    {s.missing}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 text-left text-[11px] text-muted-foreground">
                  Avg missing
                </td>
                {digitStats.map((s) => (
                  <td key={s.digit} className="px-1.5 py-2 text-zinc-400">
                    {s.avgMissing}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 text-left text-[11px] text-muted-foreground">
                  Frequency
                </td>
                {digitStats.map((s) => (
                  <td key={s.digit} className="px-1.5 py-2 font-semibold text-white">
                    {s.frequency}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 text-left text-[11px] text-muted-foreground">
                  Max consecutive
                </td>
                {digitStats.map((s) => (
                  <td key={s.digit} className="px-1.5 py-2 text-zinc-300">
                    {s.maxConsecutive}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2D Trend Grid with SVG Line */}
      <div className="overflow-x-auto">
        <div className="min-w-[540px] sm:min-w-[640px]">
          <div className="grid grid-cols-[140px_1fr_44px] border-b border-white/10 bg-white/[0.02] px-3 py-2.5 text-center font-mono text-[11px] uppercase tracking-wider text-muted-foreground sm:grid-cols-[170px_1fr_56px] sm:px-4">
            <div>Period</div>
            <div className="grid grid-cols-10">
              {DIGITS.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div>Size</div>
          </div>

          <ScrollArea className="h-[440px] sm:h-[480px]">
            <div className="relative">
              {rows.length > 1 && (
                <svg
                  className="pointer-events-none absolute top-0 left-[140px] h-full w-[calc(100%-184px)] sm:left-[170px] sm:w-[calc(100%-226px)]"
                  viewBox={`0 0 1000 ${svgHeight}`}
                  preserveAspectRatio="none"
                >
                  <polyline
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    points={polyPoints}
                  />
                </svg>
              )}

              <div className="divide-y divide-white/[0.06]">
                {rows.map((row) => (
                  <div
                    key={row.period}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className="grid grid-cols-[140px_1fr_44px] items-center px-3 text-center transition-colors hover:bg-white/[0.03] sm:grid-cols-[170px_1fr_56px] sm:px-4"
                  >
                    <div className="font-mono text-[11px] text-zinc-300 sm:text-xs">
                      {row.period}
                    </div>
                    <div className="relative z-10 grid grid-cols-10 items-center">
                      {DIGITS.map((d) => {
                        const isHit = row.number === d;
                        return (
                          <div key={d} className="flex justify-center">
                            <span
                              className={
                                isHit
                                  ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-white font-mono text-xs font-bold text-black shadow-[0_0_12px_rgba(255,255,255,0.45)]"
                                  : "inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/10 font-mono text-[10px] text-zinc-600"
                              }
                            >
                              {d}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex justify-center">
                      <Badge
                        variant={row.size === "BIG" ? "default" : "outline"}
                        className="w-7 justify-center px-0 font-mono text-[10px]"
                      >
                        {row.size === "BIG" ? "B" : "S"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}

export function MetricsView({
  insights,
  loading,
}: {
  insights: InsightsResponse | null;
  loading: boolean;
}) {
  if (loading && !insights) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="py-12 text-center text-xs text-muted-foreground">
        Unable to load metrics.
      </div>
    );
  }

  const { total, digits, bigCount, smallCount, redCount, greenCount, violetCount } =
    insights.metrics;
  const maxDigitCount = Math.max(...digits.map((d) => d.count), 1);

  const pct = (val: number) => (total > 0 ? ((val / total) * 100).toFixed(2) : "0.00");

  return (
    <div className="space-y-6 p-5">
      {/* Top Distribution Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Big vs Small (5–9 / 0–4)
          </div>
          <div className="mt-2 flex items-baseline justify-between font-mono">
            <span className="text-lg font-semibold text-white">
              {bigCount.toLocaleString()} <span className="text-xs text-zinc-400">({pct(bigCount)}%)</span>
            </span>
            <span className="text-sm text-zinc-400">
              {smallCount.toLocaleString()} ({pct(smallCount)}%)
            </span>
          </div>
          <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-zinc-900">
            <div
              className="bg-white transition-all duration-500"
              style={{ width: `${pct(bigCount)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Red vs Green (Even / Odd)
          </div>
          <div className="mt-2 flex items-baseline justify-between font-mono">
            <span className="text-lg font-semibold text-white">
              {redCount.toLocaleString()} <span className="text-xs text-zinc-400">({pct(redCount)}%)</span>
            </span>
            <span className="text-sm text-zinc-400">
              {greenCount.toLocaleString()} ({pct(greenCount)}%)
            </span>
          </div>
          <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-zinc-900">
            <div
              className="bg-white transition-all duration-500"
              style={{ width: `${pct(redCount)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Violet Hits (0 or 5)
          </div>
          <div className="mt-2 flex items-baseline justify-between font-mono">
            <span className="text-lg font-semibold text-white">
              {violetCount.toLocaleString()}
            </span>
            <span className="text-xs text-zinc-400">{pct(violetCount)}% (exp 20.00%)</span>
          </div>
          <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-zinc-900">
            <div
              className="bg-white transition-all duration-500"
              style={{ width: `${Math.min(Number(pct(violetCount)) * 2, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 0-9 Frequency Bar Breakdown */}
      <div className="rounded-xl border border-white/10 bg-black/60 p-4">
        <div className="mb-4 flex items-center justify-between">
          <span className="font-mono text-xs font-medium text-white">
            All-Time Digit Frequency (0–9 across {total.toLocaleString()} draws)
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            Expected: 10.00% each
          </span>
        </div>

        <div className="space-y-2.5">
          {digits.map((d) => {
            const barWidth = (d.count / maxDigitCount) * 100;
            return (
              <div
                key={d.digit}
                className="grid grid-cols-[28px_1fr_104px] items-center gap-2 font-mono text-xs sm:grid-cols-[32px_1fr_140px] sm:gap-3"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white font-bold text-black">
                  {d.digit}
                </span>
                <div className="h-3 overflow-hidden rounded-full bg-zinc-900">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-500"
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <div className="text-right tabular-nums text-zinc-300">
                  {d.count.toLocaleString()}{" "}
                  <span className="text-zinc-500">({d.pct}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SignalsView({
  insights,
  loading,
}: {
  insights: InsightsResponse | null;
  loading: boolean;
}) {
  if (loading && !insights) {
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="py-12 text-center text-xs text-muted-foreground">
        Unable to load live signals.
      </div>
    );
  }

  const {
    currentSizeStreak,
    currentColorStreak,
    currentVioletDrought,
    maxSizeStreak,
    maxColorStreak,
    maxVioletDrought,
    escapeSniper,
  } = insights.signals;

  return (
    <div className="space-y-5 p-5">
      {/* Escape Sniper Banner */}
      <div className="rounded-xl border border-white/15 bg-black/80 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-black">
              <Target className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-white">
                  Streak-6 Escape Sniper Signal
                </span>
                <Badge variant={escapeSniper.active ? "default" : "outline"} className="font-mono text-[10px]">
                  {escapeSniper.active ? "TRIGGER ACTIVE" : "STANDBY"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Waits for 6+ consecutive Big/Small, then bets opposite using [209, 427, 871, 1570, 3206] Tk.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono">
            <Badge variant="secondary" className="px-3 py-1 text-xs">
              {escapeSniper.action}
            </Badge>
            {escapeSniper.active && (
              <Badge variant="default" className="px-3 py-1 text-xs">
                Stake: {escapeSniper.stakeTk} Tk
              </Badge>
            )}
          </div>
        </div>
      </div>

      {/* Current vs All-Time Max Streaks */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 uppercase tracking-wider">
              <Flame className="h-3.5 w-3.5 text-white" />
              Size Streak
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {currentSizeStreak.side}
            </Badge>
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold text-white">
            {currentSizeStreak.length} in a row
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            DB Record: {maxSizeStreak.length} ({maxSizeStreak.side})
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 uppercase tracking-wider">
              <Activity className="h-3.5 w-3.5 text-white" />
              Color Streak
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {currentColorStreak.side}
            </Badge>
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold text-white">
            {currentColorStreak.length} in a row
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            DB Record: {maxColorStreak.length} ({maxColorStreak.side})
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/60 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldCheck className="h-3.5 w-3.5 text-white" />
              Violet Drought
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              0 / 5
            </Badge>
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold text-white">
            {currentVioletDrought} draws ago
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            DB Longest Drought: {maxVioletDrought} draws
          </div>
        </div>
      </div>
    </div>
  );
}

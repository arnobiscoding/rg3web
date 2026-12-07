export interface WingoRecord {
  _id: string;
  period: string;
  number?: string;
  color?: string;
  digits?: string;
  sum?: number;
  size?: "BIG" | "SMALL";
  parity?: "EVEN" | "ODD";
  type_id?: number;
  scraped_at: string;
}

export interface PeriodGap {
  fromPeriod: string;
  toPeriod: string;
  missingCount: number;
  durationMinutes: number;
}

export type HealthSeverity = "HEALTHY" | "MINOR" | "DEGRADED" | "CRITICAL";

export interface DbHealthSummary {
  severity: HealthSeverity;
  headline: string;
  totalDocs: number;
  expectedDocs: number;
  missingTotal: number;
  completenessPct: number;
  firstPeriod: string | null;
  lastPeriod: string | null;
  gapCount: number;
  gaps: PeriodGap[];
  lastRunAt: string | null;
  latestRecord: WingoRecord | null;
  queryMs: number;
}

/**
 * Convert a 17-digit period ("YYYYMMDD10005XXXX" or "YYYYMMDD10201XXXX") into a
 * monotonic slot index so multi-day gaps and midnight rollovers are exact.
 */
export function periodToSlotIndex(period: string, drawsPerDay = 2880): number | null {
  if (!/^\d{17}$/.test(period)) return null;
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(4, 6)) - 1;
  const day = Number(period.slice(6, 8));
  const seq = Number(period.slice(13, 17));
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || !Number.isFinite(seq)) {
    return null;
  }
  const utcDay = Math.floor(Date.UTC(year, month, day) / 86_400_000);
  return utcDay * drawsPerDay + (seq - 1);
}

export function analyzePeriodContinuity(sortedIds: string[], drawsPerDay = 2880): {
  missingTotal: number;
  expectedDocs: number;
  completenessPct: number;
  gaps: PeriodGap[];
  severity: HealthSeverity;
  headline: string;
} {
  if (sortedIds.length === 0) {
    return {
      missingTotal: 0,
      expectedDocs: 0,
      completenessPct: 100,
      gaps: [],
      severity: "CRITICAL",
      headline: "Database is empty — no records found.",
    };
  }

  const gaps: PeriodGap[] = [];
  let missingTotal = 0;
  const secondsPerDraw = 86_400 / drawsPerDay;

  for (let i = 0; i < sortedIds.length - 1; i++) {
    const p1 = sortedIds[i];
    const p2 = sortedIds[i + 1];
    const s1 = periodToSlotIndex(p1, drawsPerDay);
    const s2 = periodToSlotIndex(p2, drawsPerDay);

    if (s1 === null || s2 === null) continue;
    const diff = s2 - s1;
    if (diff > 1) {
      const missingCount = diff - 1;
      missingTotal += missingCount;
      gaps.push({
        fromPeriod: p1,
        toPeriod: p2,
        missingCount,
        durationMinutes: Number(((missingCount * secondsPerDraw) / 60).toFixed(1)),
      });
    }
  }

  const expectedDocs = sortedIds.length + missingTotal;
  const completenessPct =
    expectedDocs > 0 ? Number(((sortedIds.length / expectedDocs) * 100).toFixed(3)) : 100;

  let severity: HealthSeverity = "HEALTHY";
  let headline = "100% contiguous — zero missing rows detected.";

  if (missingTotal > 240) {
    severity = "CRITICAL";
    headline = `Severe data loss: ${missingTotal.toLocaleString()} missing rows across ${gaps.length} gap(s).`;
  } else if (missingTotal > 20) {
    severity = "DEGRADED";
    headline = `Moderate gap: ${missingTotal.toLocaleString()} missing rows across ${gaps.length} gap(s).`;
  } else if (missingTotal > 0) {
    severity = "MINOR";
    headline = `Minor gap: ${missingTotal.toLocaleString()} missing row(s) across ${gaps.length} gap(s).`;
  }

  // Return largest/most recent gaps first, capped at 50 for payload hygiene
  const topGaps = [...gaps].sort((a, b) => b.missingCount - a.missingCount).slice(0, 50);

  return {
    missingTotal,
    expectedDocs,
    completenessPct,
    gaps: topGaps,
    severity,
    headline,
  };
}

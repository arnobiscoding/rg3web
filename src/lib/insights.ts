export interface TrendDigitStat {
  digit: number;
  missing: number;
  avgMissing: number;
  frequency: number;
  maxConsecutive: number;
}

export interface TrendRow {
  period: string;
  number: number;
  size: "BIG" | "SMALL";
  color: string;
}

export interface DigitMetric {
  digit: number;
  count: number;
  pct: number;
  deviationPct: number;
}

export interface InsightsResponse {
  windowLimit: number;
  queryMs: number;
  trends: {
    rows: TrendRow[];
    digitStats: TrendDigitStat[];
  };
  metrics: {
    total: number;
    digits: DigitMetric[];
    bigCount: number;
    smallCount: number;
    redCount: number;
    greenCount: number;
    violetCount: number;
  };
  signals: {
    currentSizeStreak: { side: "BIG" | "SMALL"; length: number };
    currentColorStreak: { side: "RED" | "GREEN"; length: number };
    currentVioletDrought: number;
    maxSizeStreak: { side: "BIG" | "SMALL"; length: number };
    maxColorStreak: { side: "RED" | "GREEN"; length: number };
    maxVioletDrought: number;
    escapeSniper: {
      active: boolean;
      streakLength: number;
      waitTarget: number;
      action: string;
      stakeTk: number;
    };
  };
}

export function computeWindowDigitStats(windowRowsNewestFirst: TrendRow[]): TrendDigitStat[] {
  const n = windowRowsNewestFirst.length;
  const stats: TrendDigitStat[] = [];

  for (let d = 0; d <= 9; d++) {
    let missing = n;
    let frequency = 0;
    let maxConsecutive = 0;
    let curConsecutive = 0;
    const gaps: number[] = [];
    let gapSinceLast = 0;
    let seenFirst = false;

    for (let i = 0; i < n; i++) {
      if (windowRowsNewestFirst[i].number === d) {
        if (!seenFirst) {
          missing = i;
          seenFirst = true;
        } else {
          gaps.push(gapSinceLast);
        }
        gapSinceLast = 0;
        frequency++;
        curConsecutive++;
        if (curConsecutive > maxConsecutive) {
          maxConsecutive = curConsecutive;
        }
      } else {
        if (seenFirst) {
          gapSinceLast++;
        }
        curConsecutive = 0;
      }
    }

    const avgMissing =
      gaps.length > 0
        ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
        : frequency === 1
          ? Math.max(missing, n - 1 - missing)
          : n;

    stats.push({
      digit: d,
      missing,
      avgMissing,
      frequency,
      maxConsecutive,
    });
  }

  return stats;
}

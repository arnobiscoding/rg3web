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

export type SniperOutcome =
  | "TARGET_HIT"
  | "ESCAPED_BREAKEVEN"
  | "BUST"
  | "NO_TRIGGER"
  | "INCOMPLETE";

export interface SniperDayResult {
  date: string;
  draws: number;
  bets: number;
  wagered: number;
  pnl: number;
  outcome: SniperOutcome;
}

export interface EscapeSniperBacktest {
  waitStreak: number;
  maxRiskTk: number;
  stakes: number[];
  totalDays: number;
  targetHits: number;
  escapes: number;
  busts: number;
  totalPnl: number;
  avgBetsPerDay: number;
  avgTurnoverPerDay: number;
  days: SniperDayResult[];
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
  sniperBacktest: EscapeSniperBacktest;
}

export const ESCAPE_SNIPER_STAKES = [209, 427, 871, 1570, 3206] as const;

export function simulateEscapeSniperDay(
  date: string,
  numbers: number[],
  waitStreak = 6
): SniperDayResult {
  const sizes = numbers.map((n) => (n >= 5 ? 1 : 0));
  if (sizes.length < 2) {
    return { date, draws: numbers.length, bets: 0, wagered: 0, pnl: 0, outcome: "NO_TRIGGER" };
  }

  let pnl = 0;
  let bulletIdx = 0;
  let bets = 0;
  let wagered = 0;
  let inSequence = false;
  let curStreak = 1;

  for (let i = 1; i < sizes.length; i++) {
    if (inSequence || curStreak >= waitStreak) {
      inSequence = true;
      const stake = ESCAPE_SNIPER_STAKES[bulletIdx];
      const betBig = 1 - sizes[i - 1];
      bets++;
      wagered += stake;

      if (sizes[i] === betBig) {
        pnl += stake * 0.96;
        return {
          date,
          draws: numbers.length,
          bets,
          wagered,
          pnl: Number(pnl.toFixed(2)),
          outcome: pnl >= 100 ? "TARGET_HIT" : "ESCAPED_BREAKEVEN",
        };
      } else {
        pnl -= stake;
        bulletIdx++;
        if (bulletIdx >= ESCAPE_SNIPER_STAKES.length) {
          return {
            date,
            draws: numbers.length,
            bets,
            wagered,
            pnl: Number(pnl.toFixed(2)),
            outcome: "BUST",
          };
        }
      }
    }

    if (sizes[i] === sizes[i - 1]) {
      curStreak++;
    } else {
      curStreak = 1;
    }
  }

  return {
    date,
    draws: numbers.length,
    bets,
    wagered,
    pnl: Number(pnl.toFixed(2)),
    outcome: bets === 0 ? "NO_TRIGGER" : "INCOMPLETE",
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

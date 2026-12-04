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

export type Algo500Id = "ladder5" | "sniper2" | "ladder4" | "adaptive";

export interface Algo500DayResult {
  date: string;
  draws: number;
  bets: number;
  wagered: number;
  pnl: number;
  outcome: "TARGET_HIT" | "BUST" | "STOP_LOSS" | "INCOMPLETE";
}

export interface Algo500Summary {
  id: Algo500Id;
  name: string;
  ruleSummary: string;
  stakesLabel: string;
  maxRiskTk: number;
  totalDays: number;
  winDays: number;
  bustDays: number;
  totalPnl: number;
  noRefillEndBal: number;
  noRefillSurvived: boolean;
  avgBetsPerDay: number;
  avgTurnoverPerDay: number;
  days: Algo500DayResult[];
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
  algo500Backtests: Algo500Summary[];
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

export function simulateLadder500Day(
  date: string,
  numbers: number[],
  stakes: readonly number[],
  waitStreak: number,
  startCapital = 500,
  targetProfit = 100
): Algo500DayResult {
  const sizes = numbers.map((n) => (n >= 5 ? 1 : 0));
  let bal = startCapital;
  let step = 0;
  let bets = 0;
  let wagered = 0;
  let curStreak = 1;

  for (let i = 1; i < sizes.length; i++) {
    if (bal - startCapital >= targetProfit) {
      return {
        date,
        draws: numbers.length,
        bets,
        wagered,
        pnl: Number((bal - startCapital).toFixed(2)),
        outcome: "TARGET_HIT",
      };
    }

    if (step > 0 || curStreak >= waitStreak) {
      const stake = stakes[step];
      if (stake > bal) {
        return {
          date,
          draws: numbers.length,
          bets,
          wagered,
          pnl: Number((bal - startCapital).toFixed(2)),
          outcome: "BUST",
        };
      }

      const betBig = 1 - sizes[i - 1];
      bets++;
      wagered += stake;

      if (sizes[i] === betBig) {
        bal += stake * 0.96;
        step = 0;
        if (bal - startCapital >= targetProfit) {
          return {
            date,
            draws: numbers.length,
            bets,
            wagered,
            pnl: Number((bal - startCapital).toFixed(2)),
            outcome: "TARGET_HIT",
          };
        }
      } else {
        bal -= stake;
        step++;
        if (step >= stakes.length) {
          return {
            date,
            draws: numbers.length,
            bets,
            wagered,
            pnl: Number((bal - startCapital).toFixed(2)),
            outcome: "BUST",
          };
        }
      }
    }

    curStreak = sizes[i] === sizes[i - 1] ? curStreak + 1 : 1;
  }

  return {
    date,
    draws: numbers.length,
    bets,
    wagered,
    pnl: Number((bal - startCapital).toFixed(2)),
    outcome: "INCOMPLETE",
  };
}

export function simulateAdaptive500Day(
  date: string,
  numbers: number[],
  startCapital = 500,
  targetProfit = 100,
  stopLoss = 200,
  scoreThreshold = 2.2
): Algo500DayResult {
  const sizes = numbers.map((n) => (n >= 5 ? 1 : 0));
  let bal = startCapital;
  let lossStep = 0;
  let bets = 0;
  let wagered = 0;
  let curStreak = 1;

  for (let i = 50; i < sizes.length; i++) {
    const dayPnl = bal - startCapital;
    if (dayPnl >= targetProfit) {
      return {
        date,
        draws: numbers.length,
        bets,
        wagered,
        pnl: Number(dayPnl.toFixed(2)),
        outcome: "TARGET_HIT",
      };
    }
    if (dayPnl <= -stopLoss || bal < 5) {
      return {
        date,
        draws: numbers.length,
        bets,
        wagered,
        pnl: Number(dayPnl.toFixed(2)),
        outcome: bal < 5 ? "BUST" : "STOP_LOSS",
      };
    }

    curStreak = sizes[i - 1] === sizes[i - 2] ? curStreak + 1 : 1;

    let s20 = 0;
    for (let k = i - 20; k < i; k++) s20 += sizes[k];
    let s50 = 0;
    for (let k = i - 50; k < i; k++) s50 += sizes[k];

    const z20 = (s20 - 10) / Math.sqrt(5);
    const z50 = (s50 - 25) / Math.sqrt(12.5);
    const streakDir = sizes[i - 1] === 1 ? 1 : -1;
    const streakScore = Math.max(0, curStreak - 3) * 0.65 * streakDir;
    const score = 0.45 * z20 + 0.3 * z50 + streakScore;

    if (Math.abs(score) >= scoreThreshold) {
      const betBig = score > 0 ? 0 : 1;
      const basePct = Math.abs(score) < 3.0 ? 0.04 : 0.06;
      const mult = [1.0, 2.1, 4.4][Math.min(lossStep, 2)];
      const stake = Math.max(5, Math.min(Math.round(bal * basePct * mult), Math.floor(bal)));
      if (stake <= 0) break;

      bets++;
      wagered += stake;
      if (sizes[i] === betBig) {
        bal += stake * 0.96;
        lossStep = 0;
      } else {
        bal -= stake;
        lossStep = (lossStep + 1) % 3;
      }
    }
  }

  const finalPnl = Number((bal - startCapital).toFixed(2));
  return {
    date,
    draws: numbers.length,
    bets,
    wagered,
    pnl: finalPnl,
    outcome:
      finalPnl >= targetProfit
        ? "TARGET_HIT"
        : finalPnl <= -stopLoss
          ? "STOP_LOSS"
          : "INCOMPLETE",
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

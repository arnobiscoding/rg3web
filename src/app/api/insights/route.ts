import { NextRequest, NextResponse } from "next/server";
import { getWingoCollection } from "@/lib/mongodb";
import {
  computeWindowDigitStats,
  ESCAPE_SNIPER_STAKES,
  simulateAdaptive500Day,
  simulateEscapeSniperDay,
  simulateLadder500Day,
  type Algo500DayResult,
  type Algo500Id,
  type Algo500Summary,
  type DigitMetric,
  type InsightsResponse,
  type SniperDayResult,
  type TrendRow,
} from "@/lib/insights";

const ALLOWED_LIMITS = new Set([10, 50, 100, 200, 500]);

export async function GET(request: NextRequest) {
  const start = performance.now();
  const { searchParams } = request.nextUrl;
  const requested = Number(searchParams.get("limit") || "100");
  const windowLimit = ALLOWED_LIMITS.has(requested) ? requested : 100;

  try {

    const collection = await getWingoCollection<{
      _id: string;
      number: string;
      color: string;
    }>();

    // Covered/lightweight chronological scan for all-time metrics, streaks, and trend window
    const docs = await collection
      .find({}, { projection: { _id: 1, number: 1, color: 1 } })
      .sort({ _id: 1 })
      .toArray();

    const total = docs.length;
    const digitCounts = new Array<number>(10).fill(0);
    let bigCount = 0;
    let smallCount = 0;
    let redCount = 0;
    let greenCount = 0;
    let violetCount = 0;

    let curSizeSide: "BIG" | "SMALL" = "BIG";
    let curSizeLen = 0;
    let maxSizeSide: "BIG" | "SMALL" = "BIG";
    let maxSizeLen = 0;

    let curColorSide: "RED" | "GREEN" = "RED";
    let curColorLen = 0;
    let maxColorSide: "RED" | "GREEN" = "RED";
    let maxColorLen = 0;

    let curVioletDrought = 0;
    let maxVioletDrought = 0;
    const dayBuckets = new Map<string, number[]>();

    for (const doc of docs) {
      const num = Number.parseInt(String(doc.number), 10);
      if (Number.isNaN(num) || num < 0 || num > 9) continue;

      const rawDate = String(doc._id).slice(0, 8);
      const formattedDate =
        rawDate.length === 8
          ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
          : "Unknown";
      const bucket = dayBuckets.get(formattedDate);
      if (bucket) {
        bucket.push(num);
      } else {
        dayBuckets.set(formattedDate, [num]);
      }

      digitCounts[num]++;
      const isBig = num >= 5;
      const isRed = num % 2 === 0;
      const isViolet = num === 0 || num === 5;

      if (isBig) bigCount++;
      else smallCount++;

      if (isRed) redCount++;
      else greenCount++;

      if (isViolet) {
        violetCount++;
        curVioletDrought = 0;
      } else {
        curVioletDrought++;
        if (curVioletDrought > maxVioletDrought) {
          maxVioletDrought = curVioletDrought;
        }
      }

      const sizeSide: "BIG" | "SMALL" = isBig ? "BIG" : "SMALL";
      if (sizeSide === curSizeSide) {
        curSizeLen++;
      } else {
        curSizeSide = sizeSide;
        curSizeLen = 1;
      }
      if (curSizeLen > maxSizeLen) {
        maxSizeLen = curSizeLen;
        maxSizeSide = curSizeSide;
      }

      const colorSide: "RED" | "GREEN" = isRed ? "RED" : "GREEN";
      if (colorSide === curColorSide) {
        curColorLen++;
      } else {
        curColorSide = colorSide;
        curColorLen = 1;
      }
      if (curColorLen > maxColorLen) {
        maxColorLen = curColorLen;
        maxColorSide = curColorSide;
      }
    }

    const expectedPerDigit = total > 0 ? total / 10 : 1;
    const digits: DigitMetric[] = digitCounts.map((count, digit) => ({
      digit,
      count,
      pct: total > 0 ? Number(((count / total) * 100).toFixed(2)) : 0,
      deviationPct:
        total > 0
          ? Number((((count - expectedPerDigit) / expectedPerDigit) * 100).toFixed(1))
          : 0,
    }));

    const windowSlice = docs.slice(-windowLimit).reverse();
    const trendRows: TrendRow[] = windowSlice.map((d) => {
      const num = Number.parseInt(String(d.number), 10);
      return {
        period: String(d._id),
        number: num,
        size: num >= 5 ? "BIG" : "SMALL",
        color: String(d.color ?? ""),
      };
    });

    const digitStats = computeWindowDigitStats(trendRows);

    const sniperActive = curSizeLen >= 6;
    const sniperBetSide = curSizeSide === "BIG" ? "SMALL (0-4)" : "BIG (5-9)";
    const sniperBulletIdx = sniperActive
      ? Math.min(curSizeLen - 6, ESCAPE_SNIPER_STAKES.length - 1)
      : 0;

    const sniperDays: SniperDayResult[] = [];
    for (const [date, nums] of dayBuckets.entries()) {
      sniperDays.push(simulateEscapeSniperDay(date, nums, 6));
    }

    const totalPnl = Number(
      sniperDays.reduce((sum, d) => sum + d.pnl, 0).toFixed(2)
    );
    const totalBets = sniperDays.reduce((sum, d) => sum + d.bets, 0);
    const totalWagered = sniperDays.reduce((sum, d) => sum + d.wagered, 0);
    const targetHits = sniperDays.filter((d) => d.outcome === "TARGET_HIT").length;
    const escapes = sniperDays.filter((d) => d.outcome === "ESCAPED_BREAKEVEN").length;
    const busts = sniperDays.filter((d) => d.outcome === "BUST").length;

    const build500Summary = (
      id: Algo500Id,
      name: string,
      ruleSummary: string,
      stakesLabel: string,
      maxRiskTk: number,
      runDay: (date: string, nums: number[], capital: number) => Algo500DayResult
    ): Algo500Summary => {
      const dailyResults: Algo500DayResult[] = [];
      let noRefillBal = 500;
      let noRefillSurvived = true;

      for (const [date, nums] of dayBuckets.entries()) {
        dailyResults.push(runDay(date, nums, 500));
        if (noRefillSurvived) {
          const cont = runDay(date, nums, noRefillBal);
          noRefillBal = Number((noRefillBal + cont.pnl).toFixed(2));
          if (noRefillBal < 15) {
            noRefillSurvived = false;
          }
        }
      }

      const dCount = dailyResults.length;
      const totPnl = Number(dailyResults.reduce((s, d) => s + d.pnl, 0).toFixed(2));
      const totBets = dailyResults.reduce((s, d) => s + d.bets, 0);
      const totWag = dailyResults.reduce((s, d) => s + d.wagered, 0);

      return {
        id,
        name,
        ruleSummary,
        stakesLabel,
        maxRiskTk,
        totalDays: dCount,
        winDays: dailyResults.filter((d) => d.pnl > 0).length,
        bustDays: dailyResults.filter((d) => d.outcome === "BUST" || d.outcome === "STOP_LOSS").length,
        totalPnl: totPnl,
        noRefillEndBal: noRefillBal,
        noRefillSurvived,
        avgBetsPerDay: dCount > 0 ? Number((totBets / dCount).toFixed(1)) : 0,
        avgTurnoverPerDay: dCount > 0 ? Math.round(totWag / dCount) : 0,
        days: [...dailyResults].reverse(),
      };
    };

    const algo500Backtests: Algo500Summary[] = [
      build500Summary(
        "ladder5",
        "5-Bullet Ladder",
        "Highest MC win rate (~79.5%). Waits for 3 identical Big/Small, then bets opposite.",
        "[15, 31, 64, 131, 259]",
        500,
        (date, nums, cap) => simulateLadder500Day(date, nums, [15, 31, 64, 131, 259], 3, cap, 100)
      ),
      build500Summary(
        "sniper2",
        "2-Bullet Sniper",
        "Lowest fee drag (-4.32 Tk/d). Waits for 6-streak, risks 319 Tk (keeps 181 Tk reserve).",
        "[105, 214]",
        319,
        (date, nums, cap) => simulateLadder500Day(date, nums, [105, 214], 6, cap, 100)
      ),
      build500Summary(
        "ladder4",
        "4-Bullet Ladder",
        "Balanced 4-step recovery (~77.1% MC). Waits for 4 identical Big/Small.",
        "[30, 62, 127, 260]",
        479,
        (date, nums, cap) => simulateLadder500Day(date, nums, [30, 62, 127, 260], 4, cap, 100)
      ),
      build500Summary(
        "adaptive",
        "Adaptive Imbalance",
        "Flexible z20 + z50 + streak score (|z| ≥ 2.2), 4–6% bankroll sizing, -200 Tk stop-loss.",
        "4–6% dynamic",
        500,
        (date, nums, cap) => simulateAdaptive500Day(date, nums, cap, 100, 200, 2.2)
      ),
    ];

    const payload: InsightsResponse = {
      windowLimit,
      queryMs: Math.round(performance.now() - start),
      trends: {
        rows: trendRows,
        digitStats,
      },
      metrics: {
        total,
        digits,
        bigCount,
        smallCount,
        redCount,
        greenCount,
        violetCount,
      },
      signals: {
        currentSizeStreak: { side: curSizeSide, length: curSizeLen },
        currentColorStreak: { side: curColorSide, length: curColorLen },
        currentVioletDrought: curVioletDrought,
        maxSizeStreak: { side: maxSizeSide, length: maxSizeLen },
        maxColorStreak: { side: maxColorSide, length: maxColorLen },
        maxVioletDrought,
        escapeSniper: {
          active: sniperActive,
          streakLength: curSizeLen,
          waitTarget: 6,
          action: sniperActive
            ? `BET ${sniperBetSide} (Bullet ${sniperBulletIdx + 1}/5)`
            : `WAIT (${curSizeLen}/6 ${curSizeSide})`,
          stakeTk: sniperActive ? ESCAPE_SNIPER_STAKES[sniperBulletIdx] : 0,
        },
      },
      sniperBacktest: {
        waitStreak: 6,
        maxRiskTk: ESCAPE_SNIPER_STAKES.reduce((a, b) => a + b, 0),
        stakes: [...ESCAPE_SNIPER_STAKES],
        totalDays: sniperDays.length,
        targetHits,
        escapes,
        busts,
        totalPnl,
        avgBetsPerDay:
          sniperDays.length > 0 ? Number((totalBets / sniperDays.length).toFixed(2)) : 0,
        avgTurnoverPerDay:
          sniperDays.length > 0 ? Math.round(totalWagered / sniperDays.length) : 0,
        days: [...sniperDays].reverse(),
      },
      algo500Backtests,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Error computing insights:", error);
    return NextResponse.json(
      { error: "Failed to compute WinGo insights." },
      { status: 500 }
    );
  }
}

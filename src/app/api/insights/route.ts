import { NextRequest, NextResponse } from "next/server";
import { getWingoCollection } from "@/lib/mongodb";
import {
  computeWindowDigitStats,
  type DigitMetric,
  type InsightsResponse,
  type TrendRow,
} from "@/lib/insights";

const ALLOWED_LIMITS = new Set([10, 50, 100, 200, 500]);

export async function GET(request: NextRequest) {
  const start = performance.now();

  try {
    const { searchParams } = new URL(request.url);
    const requested = Number(searchParams.get("limit") || "100");
    const windowLimit = ALLOWED_LIMITS.has(requested) ? requested : 100;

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

    for (const doc of docs) {
      const num = Number.parseInt(String(doc.number), 10);
      if (Number.isNaN(num) || num < 0 || num > 9) continue;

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
    const sniperLadder = [209, 427, 871, 1570, 3206];
    const sniperBulletIdx = sniperActive ? Math.min(curSizeLen - 6, sniperLadder.length - 1) : 0;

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
          stakeTk: sniperActive ? sniperLadder[sniperBulletIdx] : 0,
        },
      },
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

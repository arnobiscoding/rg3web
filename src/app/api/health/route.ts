import { NextResponse } from "next/server";
import { getWingoCollection } from "@/lib/mongodb";
import { analyzePeriodContinuity, type DbHealthSummary, type WingoRecord } from "@/lib/wingo";

export async function GET() {
  const start = performance.now();

  try {
    const collection = await getWingoCollection<WingoRecord>();

    // Covered _id index scan + latest record + latest scrape timestamp in parallel
    const [idDocs, latestByPeriod, latestByScrape] = await Promise.all([
      collection.find({}, { projection: { _id: 1 } }).sort({ _id: 1 }).toArray(),
      collection.findOne({}, { sort: { _id: -1 } }),
      collection.findOne({}, { sort: { scraped_at: -1 }, projection: { scraped_at: 1 } }),
    ]);

    const sortedIds = idDocs.map((d) => String(d._id));
    const continuity = analyzePeriodContinuity(sortedIds);
    const queryMs = Math.round(performance.now() - start);

    const payload: DbHealthSummary = {
      severity: continuity.severity,
      headline: continuity.headline,
      totalDocs: sortedIds.length,
      expectedDocs: continuity.expectedDocs,
      missingTotal: continuity.missingTotal,
      completenessPct: continuity.completenessPct,
      firstPeriod: sortedIds[0] ?? null,
      lastPeriod: sortedIds[sortedIds.length - 1] ?? null,
      gapCount: continuity.gaps.length,
      gaps: continuity.gaps,
      lastRunAt: latestByScrape?.scraped_at ?? latestByPeriod?.scraped_at ?? null,
      latestRecord: latestByPeriod ?? null,
      queryMs,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Error computing DB health:", error);
    return NextResponse.json(
      { error: "Failed to compute database health." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getGameCollection, type GameType } from "@/lib/mongodb";
import type { WingoRecord } from "@/lib/wingo";

export async function GET(request: NextRequest) {
  const start = performance.now();
  const { searchParams } = request.nextUrl;
  const game: GameType = searchParams.get("game") === "5d" ? "5d" : "wingo";
  const sortParam = searchParams.get("sort") === "asc" ? "asc" : "desc";
  const direction = searchParams.get("direction") === "prev" ? "prev" : "next";
  const cursor = searchParams.get("cursor")?.trim() || null;
  const rawLimit = Number(searchParams.get("limit") || "50");
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 50, 10), 200);

  try {

    const collection = await getGameCollection<WingoRecord>(game);

    // Determine MongoDB filter & sort direction for O(log N) keyset pagination on _id
    let filter: Record<string, unknown> = {};
    let mongoSortDir: 1 | -1 = sortParam === "desc" ? -1 : 1;
    let shouldReverse = false;

    if (cursor) {
      if (direction === "next") {
        filter = { _id: sortParam === "desc" ? { $lt: cursor } : { $gt: cursor } };
      } else {
        // Stepping backwards: invert operator and sort, then reverse slice
        filter = { _id: sortParam === "desc" ? { $gt: cursor } : { $lt: cursor } };
        mongoSortDir = sortParam === "desc" ? 1 : -1;
        shouldReverse = true;
      }
    }

    const [rawDocs, totalCount] = await Promise.all([
      collection
        .find(filter)
        .sort({ _id: mongoSortDir })
        .limit(limit + 1)
        .toArray(),
      collection.estimatedDocumentCount(),
    ]);

    const hasMoreInDirection = rawDocs.length > limit;
    let items = hasMoreInDirection ? rawDocs.slice(0, limit) : rawDocs;
    if (shouldReverse) {
      items = items.reverse();
    }

    const firstId = items[0]?._id ?? null;
    const lastId = items[items.length - 1]?._id ?? null;

    let hasNext = false;
    let hasPrev = false;

    if (items.length > 0) {
      if (!cursor) {
        hasPrev = false;
        hasNext = hasMoreInDirection;
      } else if (direction === "next") {
        hasPrev = true;
        hasNext = hasMoreInDirection;
      } else {
        hasPrev = hasMoreInDirection;
        hasNext = true;
      }
    }

    const queryMs = Math.round(performance.now() - start);

    return NextResponse.json({
      items,
      totalCount,
      sort: sortParam,
      limit,
      hasNext,
      hasPrev,
      nextCursor: hasNext ? lastId : null,
      prevCursor: hasPrev ? firstId : null,
      queryMs,
    });
  } catch (error) {
    console.error("Error fetching Wingo records:", error);
    return NextResponse.json(
      { error: "Failed to fetch Wingo records from MongoDB." },
      { status: 500 }
    );
  }
}

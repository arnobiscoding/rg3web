import { NextRequest, NextResponse } from "next/server";
import type { GameType } from "@/lib/mongodb";
import { runMiniScraper, type LogLevel, type ScrapeResult } from "@/lib/scraper";

function formatLogTime(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export async function POST(request: NextRequest) {
  let body: { untilExisting?: boolean; pages?: number; game?: "wingo" | "5d" | "both" } = {};
  try {
    body = (await request.json()) as {
      untilExisting?: boolean;
      pages?: number;
      game?: "wingo" | "5d" | "both";
    };
  } catch {
    // Allow empty body with defaults
  }

  const untilExisting = body.untilExisting ?? true;
  const totalPages = typeof body.pages === "number" ? body.pages : 5;
  const games: GameType[] =
    body.game === "both" ? ["wingo", "5d"] : body.game === "5d" ? ["5d"] : ["wingo"];
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      const onLog = (level: LogLevel, message: string) => {
        send({
          type: "log",
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: formatLogTime(),
          level,
          message,
        });
      };

      try {
        let aggregate: ScrapeResult = {
          added: 0,
          modified: 0,
          collected: 0,
          validCount: 0,
          latestPeriod: null,
          durationMs: 0,
        };

        for (const g of games) {
          const res = await runMiniScraper({
            game: g,
            totalPages,
            pageSize: 100,
            untilExisting,
            onLog,
          });
          aggregate = {
            added: aggregate.added + res.added,
            modified: aggregate.modified + res.modified,
            collected: aggregate.collected + res.collected,
            validCount: aggregate.validCount + res.validCount,
            latestPeriod: res.latestPeriod ?? aggregate.latestPeriod,
            durationMs: aggregate.durationMs + res.durationMs,
          };
        }

        send({ type: "done", result: aggregate });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Scraper failed unexpectedly.";
        onLog("ERROR", message);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const gameParam = request.nextUrl.searchParams.get("game");
  const games: GameType[] =
    gameParam === "both" ? ["wingo", "5d"] : gameParam === "5d" ? ["5d"] : ["wingo"];

  const logs: Array<{ level: LogLevel; message: string }> = [];
  try {
    const results: Record<string, ScrapeResult> = {};
    for (const g of games) {
      results[g] = await runMiniScraper({
        game: g,
        totalPages: 5,
        pageSize: 100,
        untilExisting: true,
        onLog: (level, message) => logs.push({ level, message }),
      });
    }
    return NextResponse.json({
      ok: true,
      result: games.length === 1 ? results[games[0]] : results,
      logs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scraper failed";
    return NextResponse.json({ ok: false, error: message, logs }, { status: 500 });
  }
}

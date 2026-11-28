import { NextRequest, NextResponse } from "next/server";
import { runMiniScraper, type LogLevel } from "@/lib/scraper";

function formatLogTime(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export async function POST(request: NextRequest) {
  let body: { untilExisting?: boolean; pages?: number } = {};
  try {
    body = (await request.json()) as { untilExisting?: boolean; pages?: number };
  } catch {
    // Allow empty body with defaults
  }

  const untilExisting = body.untilExisting ?? true;
  const totalPages = typeof body.pages === "number" ? body.pages : 5;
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
        const result = await runMiniScraper({
          totalPages,
          pageSize: 100,
          untilExisting,
          onLog,
        });
        send({ type: "done", result });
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

  const logs: Array<{ level: LogLevel; message: string }> = [];
  try {
    const result = await runMiniScraper({
      totalPages: 5,
      pageSize: 100,
      untilExisting: true,
      onLog: (level, message) => logs.push({ level, message }),
    });
    return NextResponse.json({ ok: true, result, logs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scraper failed";
    return NextResponse.json({ ok: false, error: message, logs }, { status: 500 });
  }
}

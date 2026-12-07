"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsUpDown,
  Clock,
  Crosshair,
  Database,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TypingAnimation } from "@/components/ui/typing-animation";
import { Algo500Card } from "@/components/Algo500Card";
import { MetricsView, SignalsView, TrendsView } from "@/components/ExplorerViews";
import type { InsightsResponse } from "@/lib/insights";
import type { ScrapeResult } from "@/lib/scraper";
import type { DbHealthSummary, HealthSeverity, WingoRecord } from "@/lib/wingo";

type ExplorerView = "records" | "trends" | "metrics" | "signals";

const EXPLORER_VIEWS: Array<{ value: ExplorerView; label: string; hint: string }> = [
  { value: "records", label: "Records", hint: "Paginated raw DB rows" },
  { value: "trends", label: "Trends", hint: "2D digit chart & missing stats" },
  { value: "metrics", label: "Metrics", hint: "All-time 0–9 & Big/Small counts" },
  { value: "signals", label: "Signals & Streaks", hint: "Live streaks & Escape Sniper" },
];

interface ScraperLogEntry {
  id: string;
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR" | "SUCCESS";
  message: string;
}

interface RecordsResponse {
  items: WingoRecord[];
  totalCount: number;
  sort: "asc" | "desc";
  limit: number;
  hasNext: boolean;
  hasPrev: boolean;
  nextCursor: string | null;
  prevCursor: string | null;
  queryMs: number;
}

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return "Unknown";
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return "Unknown";

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ${diffHr % 24}h ago`;
}

function formatTimestamp(isoString: string | null): string {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getSeverityMeta(severity: HealthSeverity) {
  switch (severity) {
    case "HEALTHY":
      return { label: "HEALTHY", Icon: ShieldCheck, variant: "default" as const };
    case "MINOR":
      return { label: "MINOR GAPS", Icon: AlertTriangle, variant: "secondary" as const };
    case "DEGRADED":
      return { label: "DEGRADED", Icon: ShieldAlert, variant: "outline" as const };
    case "CRITICAL":
      return { label: "CRITICAL", Icon: XCircle, variant: "outline" as const };
  }
}

export default function HomePage() {
  const [activeGame, setActiveGame] = useState<"wingo" | "5d">("wingo");
  const [health, setHealth] = useState<DbHealthSummary | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [showGaps, setShowGaps] = useState(false);

  const [recordsData, setRecordsData] = useState<RecordsResponse | null>(null);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [limit, setLimit] = useState<number>(50);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [explorerView, setExplorerView] = useState<ExplorerView>("records");
  const [viewComboOpen, setViewComboOpen] = useState(false);
  const [trendLimit, setTrendLimit] = useState<number>(100);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [showSniperDays, setShowSniperDays] = useState(false);

  const [untilExisting, setUntilExisting] = useState(true);
  const [isScraping, setIsScraping] = useState(false);
  const [scraperLogs, setScraperLogs] = useState<ScraperLogEntry[]>([]);
  const [scrapeResult, setScrapeResult] = useState<ScrapeResult | null>(null);
  const [scrapeStatus, setScrapeStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const isScrapingRef = useRef(false);
  const pendingLogsRef = useRef<ScraperLogEntry[]>([]);
  const logTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const terminalScrollRef = useRef<HTMLDivElement | null>(null);

  const loadHealth = useCallback(async (game: "wingo" | "5d") => {
    try {
      const res = await fetch(`/api/health?game=${game}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: DbHealthSummary = await res.json();
      setHealth(json);
      setHealthError(null);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "Failed to load DB health");
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadRecords = useCallback(
    async (opts: {
      game: "wingo" | "5d";
      sort: "asc" | "desc";
      limit: number;
      cursor?: string | null;
      direction?: "next" | "prev";
    }) => {
      try {
        const params = new URLSearchParams({
          game: opts.game,
          sort: opts.sort,
          limit: String(opts.limit),
          direction: opts.direction ?? "next",
        });
        if (opts.cursor) {
          params.set("cursor", opts.cursor);
        }
        const res = await fetch(`/api/records?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: RecordsResponse = await res.json();
        setRecordsData(json);
        setRecordsError(null);
      } catch (err) {
        setRecordsError(err instanceof Error ? err.message : "Failed to load records");
      } finally {
        setRecordsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetch(`/api/health?game=${activeGame}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<DbHealthSummary>;
      })
      .then((json) => {
        if (!active) return;
        setHealth(json);
        setHealthError(null);
      })
      .catch((err) => {
        if (!active) return;
        setHealthError(err instanceof Error ? err.message : "Failed to load DB health");
      })
      .finally(() => {
        if (active) setHealthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeGame]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      game: activeGame,
      sort: sortOrder,
      limit: String(limit),
      direction: "next",
    });
    fetch(`/api/records?${params.toString()}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RecordsResponse>;
      })
      .then((json) => {
        if (!active) return;
        setRecordsData(json);
        setRecordsError(null);
      })
      .catch((err) => {
        if (!active) return;
        setRecordsError(err instanceof Error ? err.message : "Failed to load records");
      })
      .finally(() => {
        if (active) setRecordsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeGame, sortOrder, limit]);

  useEffect(() => {
    const viewport = terminalScrollRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    );
    if (viewport) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "smooth" });
    }
  }, [scraperLogs]);

  const loadInsights = useCallback(async (game: "wingo" | "5d", wLimit: number) => {
    try {
      const res = await fetch(`/api/insights?game=${game}&limit=${wLimit}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: InsightsResponse = await res.json();
      setInsights(json);
    } catch {
      // handled gracefully by view empty state
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/insights?game=${activeGame}&limit=${trendLimit}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<InsightsResponse>;
      })
      .then((json) => {
        if (active) setInsights(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setInsightsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeGame, trendLimit]);

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    setHealthLoading(true);
    setRecordsLoading(true);
    setInsightsLoading(true);
    setPageNumber(1);
    await Promise.all([
      loadHealth(activeGame),
      loadRecords({ game: activeGame, sort: sortOrder, limit, cursor: null, direction: "next" }),
      loadInsights(activeGame, trendLimit),
    ]);
    setTimeout(() => setIsRefreshing(false), 300);
  };

  const handleToggleSort = () => {
    setRecordsLoading(true);
    setPageNumber(1);
    setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
  };

  const handleLimitChange = (newLimit: number) => {
    setRecordsLoading(true);
    setPageNumber(1);
    setLimit(newLimit);
  };

  const handleNextPage = () => {
    if (!recordsData?.hasNext || !recordsData.nextCursor) return;
    setRecordsLoading(true);
    setPageNumber((p) => p + 1);
    void loadRecords({
      game: activeGame,
      sort: sortOrder,
      limit,
      cursor: recordsData.nextCursor,
      direction: "next",
    });
  };

  const handlePrevPage = () => {
    if (!recordsData?.hasPrev || !recordsData.prevCursor) return;
    setRecordsLoading(true);
    setPageNumber((p) => Math.max(1, p - 1));
    void loadRecords({
      game: activeGame,
      sort: sortOrder,
      limit,
      cursor: recordsData.prevCursor,
      direction: "prev",
    });
  };

  const handleFirstPage = () => {
    setRecordsLoading(true);
    setPageNumber(1);
    void loadRecords({ game: activeGame, sort: sortOrder, limit, cursor: null, direction: "next" });
  };

  useEffect(() => {
    const viewport = terminalScrollRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    );
    if (viewport) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "smooth" });
    }
  }, [scraperLogs]);

  useEffect(() => {
    return () => {
      if (logTimerRef.current) clearInterval(logTimerRef.current);
    };
  }, []);

  const handleRunScraper = async () => {
    if (isScrapingRef.current) return;
    isScrapingRef.current = true;
    setIsScraping(true);
    setScrapeStatus("running");
    setScrapeResult(null);
    setScraperLogs([]);
    pendingLogsRef.current = [];

    if (logTimerRef.current) clearInterval(logTimerRef.current);
    logTimerRef.current = setInterval(() => {
      const next = pendingLogsRef.current.shift();
      if (next) {
        setScraperLogs((prev) => [...prev, next]);
      }
    }, 340);

    let finalStatus: "done" | "error" = "done";
    let finalResult: ScrapeResult | null = null;

    try {
      const response = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ untilExisting, pages: 5, game: activeGame }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const evt = JSON.parse(jsonStr) as
            | ({ type: "log" } & ScraperLogEntry)
            | { type: "done"; result: ScrapeResult }
            | { type: "error"; message: string };

          if (evt.type === "log") {
            pendingLogsRef.current.push({
              id: evt.id,
              timestamp: evt.timestamp,
              level: evt.level,
              message: evt.message,
            });
          } else if (evt.type === "done") {
            finalResult = evt.result;
            finalStatus = "done";
          } else if (evt.type === "error") {
            finalStatus = "error";
          }
        }
      }

      while (pendingLogsRef.current.length > 0) {
        await new Promise((r) => setTimeout(r, 120));
      }
      await new Promise((r) => setTimeout(r, 450));

      setScrapeResult(finalResult);
      setScrapeStatus(finalStatus);
      if (finalStatus === "done") {
        setHealthLoading(true);
        setRecordsLoading(true);
        setInsightsLoading(true);
        setPageNumber(1);
        void Promise.all([
          loadHealth(activeGame),
          loadRecords({ game: activeGame, sort: sortOrder, limit, cursor: null, direction: "next" }),
          loadInsights(activeGame, trendLimit),
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to trigger scraper";
      setScraperLogs((prev) => [
        ...prev,
        {
          id: `${Date.now()}-client-err`,
          timestamp: new Date().toTimeString().slice(0, 8),
          level: "ERROR",
          message: msg,
        },
      ]);
      setScrapeStatus("error");
    } finally {
      if (logTimerRef.current) {
        clearInterval(logTimerRef.current);
        logTimerRef.current = null;
      }
      isScrapingRef.current = false;
      setIsScraping(false);
    }
  };

  const severityMeta = health ? getSeverityMeta(health.severity) : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="animate-fade-in-up mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white text-black shadow-sm">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-white">
                RG3 // WinGo Monitor
              </h1>
              <Badge variant="outline" className="gap-1.5 font-mono text-[10px]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                LIVE DB
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Restless_Gambler.{activeGame === "5d" ? "5D_Dataset" : "Wingo_Dataset"} ·{" "}
              {activeGame === "5d" ? "1m (1.98x)" : "30s (1.96x)"} Continuity &amp; Explorer
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-black p-0.5">
            {(
              [
                { id: "wingo", label: "WinGo 30s" },
                { id: "5d", label: "5D 1Min" },
              ] as const
            ).map((g) => (
              <Button
                key={g.id}
                variant={activeGame === g.id ? "default" : "ghost"}
                size="xs"
                disabled={isScraping || activeGame === g.id}
                onClick={() => {
                  setHealthLoading(true);
                  setRecordsLoading(true);
                  setInsightsLoading(true);
                  setPageNumber(1);
                  setActiveGame(g.id);
                }}
                className="cursor-pointer font-mono text-xs"
              >
                {g.label}
              </Button>
            ))}
          </div>

          <Button
            onClick={handleRefreshAll}
            disabled={isRefreshing || isScraping}
            variant="outline"
            size="sm"
            className="cursor-pointer gap-2"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </header>

      <Separator className="mb-8 bg-white/10" />

      {/* Status Cards */}
      <section className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Card 1: Last Scraper Run */}
        <Card
          className="animate-fade-in-up border-white/10 bg-[#0b0b0b] transition-colors duration-300 hover:border-white/25"
          style={{ animationDelay: "60ms" }}
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Clock className="h-4 w-4 text-white" />
              Last Scraper Run
            </CardTitle>
            {health && (
              <CardAction>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {health.totalDocs.toLocaleString()} rows
                </Badge>
              </CardAction>
            )}
          </CardHeader>

          <CardContent>
            {healthLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-44" />
                <Skeleton className="h-4 w-64" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : healthError ? (
              <p className="text-sm text-muted-foreground">Error: {healthError}</p>
            ) : health ? (
              <>
                <div className="text-3xl font-semibold tracking-tight text-white">
                  {formatRelativeTime(health.lastRunAt)}
                </div>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {formatTimestamp(health.lastRunAt)}
                </p>

                {health.latestRecord && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Latest Period</span>
                      <span className="font-mono text-xs font-medium text-white">
                        {health.latestRecord.period}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-white px-1.5 font-mono text-xs font-bold text-black">
                        {health.latestRecord.digits ?? health.latestRecord.number}
                      </span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {health.latestRecord.size ??
                          (Number(health.latestRecord.number) >= 5 ? "BIG" : "SMALL")}
                      </Badge>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* Card 2: Database Health */}
        <Card
          className="animate-fade-in-up border-white/10 bg-[#0b0b0b] transition-colors duration-300 hover:border-white/25"
          style={{ animationDelay: "120ms" }}
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Activity className="h-4 w-4 text-white" />
              Database Continuity Health
            </CardTitle>
            {severityMeta && (
              <CardAction>
                <Badge variant={severityMeta.variant} className="gap-1.5 text-[11px]">
                  <severityMeta.Icon className="h-3.5 w-3.5" />
                  {severityMeta.label}
                </Badge>
              </CardAction>
            )}
          </CardHeader>

          <CardContent>
            {healthLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-52" />
                <Skeleton className="h-4 w-72" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : healthError ? (
              <p className="text-sm text-muted-foreground">Error: {healthError}</p>
            ) : health ? (
              <>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-semibold tracking-tight text-white">
                    {health.missingTotal === 0
                      ? "0 Missing"
                      : `${health.missingTotal.toLocaleString()} Missing`}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    ({health.completenessPct}% complete)
                  </span>
                </div>
                <CardDescription className="mt-1 text-xs">
                  {health.headline}
                </CardDescription>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                    {health.missingTotal === 0 ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-white" />
                    )}
                    <span className="break-all text-[11px] sm:text-xs">
                      Span:{" "}
                      <span className="font-mono text-zinc-200">
                        {health.firstPeriod ?? "—"}
                      </span>{" "}
                      →{" "}
                      <span className="font-mono text-zinc-200">
                        {health.lastPeriod ?? "—"}
                      </span>
                    </span>
                  </div>

                  {health.gapCount > 0 ? (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setShowGaps((v) => !v)}
                      className="cursor-pointer gap-1"
                    >
                      Inspect {health.gapCount} gap(s)
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          showGaps ? "rotate-180" : ""
                        }`}
                      />
                    </Button>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger>
                        <span className="cursor-default font-mono text-[11px] text-zinc-500">
                          scan {health.queryMs}ms
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Covered _id index scan across all {health.totalDocs.toLocaleString()} documents
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>

                {showGaps && health.gaps.length > 0 && (
                  <ScrollArea className="mt-3 h-40 rounded-xl border border-white/10 bg-black p-2.5">
                    <div className="mb-1.5 flex justify-between px-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
                      <span>Gap Range</span>
                      <span>Missing / Duration</span>
                    </div>
                    <div className="space-y-1">
                      {health.gaps.map((gap) => (
                        <div
                          key={`${gap.fromPeriod}-${gap.toPeriod}`}
                          className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[11px]"
                        >
                          <span className="text-zinc-300">
                            {gap.fromPeriod} → {gap.toPeriod}
                          </span>
                          <span className="text-white">
                            -{gap.missingCount} rows ({gap.durationMinutes}m)
                          </span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </>
            ) : null}
          </CardContent>
        </Card>
      </section>

      {/* Escape Sniper Backtest Card */}
      <Card
        className="animate-fade-in-up mb-8 border-white/10 bg-[#0b0b0b] transition-colors duration-300 hover:border-white/25"
        style={{ animationDelay: "140ms" }}
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Crosshair className="h-4 w-4 text-white" />
            Escape Sniper Simulation (+200 Tk/day)
          </CardTitle>
          {insights?.sniperBacktest && (
            <CardAction>
              <Badge
                variant={insights.sniperBacktest.busts === 0 ? "default" : "outline"}
                className="font-mono text-[11px]"
              >
                {insights.sniperBacktest.targetHits}/{insights.sniperBacktest.totalDays} DAYS HIT
              </Badge>
            </CardAction>
          )}
        </CardHeader>

        <CardContent>
          {insightsLoading && !insights ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : insights?.sniperBacktest ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-semibold tracking-tight text-white">
                    {insights.sniperBacktest.totalPnl >= 0 ? "+" : ""}
                    {insights.sniperBacktest.totalPnl.toLocaleString()} Tk
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    over {insights.sniperBacktest.totalDays} day(s)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <Badge variant="secondary">
                    Escapes: {insights.sniperBacktest.escapes}
                  </Badge>
                  <Badge variant={insights.sniperBacktest.busts > 0 ? "outline" : "secondary"}>
                    Busts: {insights.sniperBacktest.busts}
                  </Badge>
                  <Badge variant="outline">
                    Avg {insights.sniperBacktest.avgBetsPerDay} bets/d ·{" "}
                    {insights.sniperBacktest.avgTurnoverPerDay.toLocaleString()} Tk vol/d
                  </Badge>
                </div>
              </div>

              <p className="mt-1.5 text-xs text-muted-foreground">
                Wait for streak ≥ {insights.sniperBacktest.waitStreak} (Big/Small), then ladder{" "}
                <span className="font-mono text-zinc-300">
                  [{insights.sniperBacktest.stakes.join(", ")}]
                </span>{" "}
                Tk (max risk {insights.sniperBacktest.maxRiskTk.toLocaleString()} Tk).
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-xs">
                <span className="font-mono text-[11px] text-zinc-300">
                  Live Status: <strong className="text-white">{insights.signals.escapeSniper.action}</strong>
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setShowSniperDays((v) => !v)}
                  className="cursor-pointer gap-1"
                >
                  {showSniperDays ? "Hide" : "Day-by-Day"} ({insights.sniperBacktest.days.length})
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      showSniperDays ? "rotate-180" : ""
                    }`}
                  />
                </Button>
              </div>

              {showSniperDays && (
                <ScrollArea className="mt-3 h-56 rounded-xl border border-white/10 bg-black p-2.5">
                  <div className="space-y-1">
                    {insights.sniperBacktest.days.map((day) => (
                      <div
                        key={day.date}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px]"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-zinc-200">{day.date}</span>
                          <span className="text-zinc-500">({day.draws} draws)</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Badge
                            variant={
                              day.outcome === "TARGET_HIT"
                                ? "default"
                                : day.outcome === "ESCAPED_BREAKEVEN"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="h-4 px-1.5 text-[9px]"
                          >
                            {day.outcome}
                          </Badge>
                          <span className="text-zinc-400">
                            {day.bets} bet(s) · {day.wagered} Tk
                          </span>
                          <span className="w-20 text-right font-semibold text-white">
                            {day.pnl >= 0 ? "+" : ""}
                            {day.pnl} Tk
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* 500 Tk Capital Algorithms Card */}
      <Algo500Card algos={insights?.algo500Backtests} loading={insightsLoading} />

      {/* Dedicated Scraper Control & Live Logs Card */}
      <Card
        className="animate-fade-in-up mb-8 overflow-hidden border-white/10 bg-[#0b0b0b] py-0 shadow-2xl"
        style={{ animationDelay: "150ms" }}
      >
        <CardHeader className="border-b border-white/10 bg-white/[0.02] px-5 py-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <Terminal className="h-4 w-4 text-white" />
              <CardTitle className="font-mono text-xs font-semibold tracking-wide">
                Scraper Control &amp; Live Logs
              </CardTitle>
              <Badge
                variant={scrapeStatus === "done" ? "default" : "outline"}
                className="gap-1.5 font-mono text-[10px] uppercase"
              >
                {scrapeStatus === "running" && (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                )}
                {scrapeStatus}
              </Badge>
              {scrapeResult && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  +{scrapeResult.added} added · {scrapeResult.durationMs}ms
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Tooltip>
                <TooltipTrigger>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-black px-3 py-1.5 text-xs">
                    <Switch
                      checked={untilExisting}
                      onCheckedChange={setUntilExisting}
                      disabled={isScraping}
                    />
                    <span className="font-mono text-[11px] text-zinc-300">
                      until-existing
                    </span>
                  </label>
                </TooltipTrigger>
                <TooltipContent>
                  Stop pagination as soon as an already-stored period is reached
                </TooltipContent>
              </Tooltip>

              <Button
                onClick={handleRunScraper}
                disabled={isScraping}
                size="sm"
                className="cursor-pointer gap-2 disabled:cursor-not-allowed"
              >
                {isScraping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                {isScraping ? "Running..." : "Run Scraper"}
              </Button>

              {scraperLogs.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    setScraperLogs([]);
                    setScrapeResult(null);
                    setScrapeStatus("idle");
                  }}
                  disabled={isScraping}
                  className="cursor-pointer"
                  title="Clear logs"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <ScrollArea ref={terminalScrollRef} className="h-64 bg-black/80">
          <div className="p-2.5 font-mono text-[11px] leading-tight sm:p-3.5 sm:text-xs">
            {scraperLogs.length === 0 ? (
              <div className="flex h-52 items-center justify-center px-3 text-center text-zinc-500">
                {isScraping ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting to scraper stream...
                  </span>
                ) : (
                  <span>
                    Ready. Click <strong className="text-zinc-300">Run Scraper</strong> to fetch
                    latest WinGo records and stream logs here.
                  </span>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                {scraperLogs.map((entry, idx) => {
                  const isLast = idx === scraperLogs.length - 1;
                  return (
                    <div
                      key={entry.id}
                      className="grid grid-cols-[54px_58px_minmax(0,1fr)] items-baseline gap-2 py-0.5 sm:grid-cols-[64px_72px_minmax(0,1fr)] sm:gap-3"
                    >
                      <span className="tabular-nums text-zinc-500">{entry.timestamp}</span>
                      <Badge
                        variant={
                          entry.level === "SUCCESS"
                            ? "default"
                            : entry.level === "ERROR"
                              ? "outline"
                              : "secondary"
                        }
                        className="h-4 w-[56px] justify-center font-mono text-[9px] sm:w-[68px] sm:text-[10px]"
                      >
                        {entry.level}
                      </Badge>
                      <TypingAnimation
                        typeSpeed={16}
                        delay={0}
                        startOnView={false}
                        showCursor={isLast && isScraping}
                        cursorStyle="block"
                        className={
                          entry.level === "SUCCESS"
                            ? "block break-words font-medium leading-snug tracking-normal text-white"
                            : entry.level === "ERROR"
                              ? "block break-words leading-snug tracking-normal text-zinc-200 underline decoration-zinc-500"
                              : "block break-words leading-snug tracking-normal text-zinc-300"
                        }
                      >
                        {entry.message}
                      </TypingAnimation>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ScrollArea>
      </Card>

      {/* Records & Insights Explorer */}
      <Card
        className="animate-fade-in-up border-white/10 bg-[#0b0b0b] py-0 shadow-2xl"
        style={{ animationDelay: "180ms" }}
      >
        <CardHeader className="border-b border-white/10 px-5 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <Popover open={viewComboOpen} onOpenChange={setViewComboOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={viewComboOpen}
                      size="sm"
                      className="w-full cursor-pointer justify-between font-mono text-xs sm:w-[210px]"
                    >
                      <span>
                        {EXPLORER_VIEWS.find((v) => v.value === explorerView)?.label ??
                          "Select view"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-60" />
                    </Button>
                  }
                />
                <PopoverContent className="w-[240px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search view..." className="h-8 text-xs" />
                    <CommandList>
                      <CommandEmpty>No view found.</CommandEmpty>
                      <CommandGroup>
                        {EXPLORER_VIEWS.map((view) => (
                          <CommandItem
                            key={view.value}
                            value={`${view.label} ${view.hint}`}
                            onSelect={() => {
                              setExplorerView(view.value);
                              setViewComboOpen(false);
                            }}
                            className="cursor-pointer"
                          >
                            <Check
                              className={`mr-2 h-3.5 w-3.5 ${
                                explorerView === view.value ? "opacity-100" : "opacity-0"
                              }`}
                            />
                            <div className="flex flex-col">
                              <span className="font-mono text-xs font-medium">
                                {view.label}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {view.hint}
                              </span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              {explorerView === "records" && recordsData && (
                <Tooltip>
                  <TooltipTrigger>
                    <Badge variant="secondary" className="cursor-default font-mono text-[11px]">
                      {recordsData.queryMs}ms
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>O(log N) keyset cursor query latency</TooltipContent>
                </Tooltip>
              )}

              {explorerView !== "records" && insights && (
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {insights.queryMs}ms
                </Badge>
              )}
            </div>

            {explorerView === "records" && (
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToggleSort}
                  className="cursor-pointer gap-1.5 text-xs"
                >
                  {sortOrder === "desc" ? (
                    <ArrowDownUp className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  )}
                  ID: {sortOrder === "desc" ? "Descending (Newest)" : "Ascending (Oldest)"}
                </Button>

                <div className="flex items-center gap-1 rounded-lg border border-border bg-black p-0.5">
                  {[25, 50, 100].map((size) => (
                    <Button
                      key={size}
                      variant={limit === size ? "default" : "ghost"}
                      size="xs"
                      onClick={() => handleLimitChange(size)}
                      className="cursor-pointer font-mono text-xs"
                    >
                      {size}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {explorerView === "trends" ? (
            <TrendsView
              insights={insights}
              loading={insightsLoading}
              trendLimit={trendLimit}
              onTrendLimitChange={(newLimit) => {
                setInsightsLoading(true);
                setTrendLimit(newLimit);
              }}
            />
          ) : explorerView === "metrics" ? (
            <MetricsView insights={insights} loading={insightsLoading} />
          ) : explorerView === "signals" ? (
            <SignalsView insights={insights} loading={insightsLoading} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-white/10 bg-white/[0.02] hover:bg-white/[0.02]">
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Period (ID)
                  </TableHead>
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    {activeGame === "5d" ? "Digits" : "Number"}
                  </TableHead>
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Size
                  </TableHead>
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    {activeGame === "5d" ? "Sum / Parity" : "Color"}
                  </TableHead>
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Scraped At
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recordsLoading ? (
                  Array.from({ length: 10 }).map((_, i) => (
                    <TableRow key={i} className="border-white/[0.06]">
                      <TableCell className="px-4 py-3 text-center">
                        <Skeleton className="mx-auto h-4 w-36" />
                      </TableCell>
                      <TableCell className="px-4 text-center">
                        <Skeleton className="mx-auto h-6 w-6 rounded-md" />
                      </TableCell>
                      <TableCell className="px-4 text-center">
                        <Skeleton className="mx-auto h-5 w-16 rounded-full" />
                      </TableCell>
                      <TableCell className="px-4 text-center">
                        <Skeleton className="mx-auto h-4 w-20" />
                      </TableCell>
                      <TableCell className="px-4 text-center">
                        <Skeleton className="mx-auto h-4 w-32" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : recordsError ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      Failed to load records: {recordsError}
                    </TableCell>
                  </TableRow>
                ) : !recordsData?.items.length ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      No records found in database.
                    </TableCell>
                  </TableRow>
                ) : (
                  recordsData.items.map((row, idx) => {
                    const is5d = activeGame === "5d";
                    const isBig = is5d ? row.size === "BIG" : Number(row.number) >= 5;
                    return (
                      <TableRow
                        key={row._id}
                        className="animate-row-enter border-white/[0.06] hover:bg-white/[0.04]"
                        style={{ animationDelay: `${Math.min(idx * 12, 240)}ms` }}
                      >
                        <TableCell className="whitespace-nowrap px-2.5 text-center font-mono text-xs text-zinc-200 sm:px-4">
                          {row.period}
                        </TableCell>
                        <TableCell className="px-2.5 text-center sm:px-4">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-white/25 bg-white px-1.5 font-mono text-xs font-bold text-black">
                            {is5d ? row.digits : row.number}
                          </span>
                        </TableCell>
                        <TableCell className="px-2.5 text-center sm:px-4">
                          <Badge
                            variant={isBig ? "secondary" : "outline"}
                            className="w-16 justify-center font-mono text-[10px]"
                          >
                            {isBig ? "BIG" : "SMALL"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2.5 text-center font-mono text-[11px] uppercase text-zinc-300 sm:px-4">
                          {is5d ? `${row.sum ?? ""} (${row.parity ?? ""})` : row.color}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2.5 text-center font-mono text-[11px] text-muted-foreground sm:px-4">
                          {formatTimestamp(row.scraped_at)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>

        {explorerView === "records" && (
          <CardFooter className="flex flex-col gap-3 border-t border-white/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-mono text-xs text-muted-foreground">
              Page <span className="font-semibold text-white">{pageNumber}</span>
              {recordsData && (
                <>
                  {" "}
                  · Showing{" "}
                  <span className="text-zinc-200">{recordsData.items.length}</span> of{" "}
                  <span className="text-zinc-200">
                    {recordsData.totalCount.toLocaleString()}
                  </span>{" "}
                  records
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                onClick={handleFirstPage}
                disabled={recordsLoading || pageNumber === 1}
                className="cursor-pointer gap-1"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
                First
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={handlePrevPage}
                disabled={recordsLoading || !recordsData?.hasPrev}
                className="cursor-pointer gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <Button
                variant="default"
                size="xs"
                onClick={handleNextPage}
                disabled={recordsLoading || !recordsData?.hasNext}
                className="cursor-pointer gap-1"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>
    </main>
  );
}

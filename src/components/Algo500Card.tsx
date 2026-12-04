"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Algo500Id, Algo500Summary } from "@/lib/insights";

type SelectionValue = "all" | Algo500Id;

export function Algo500Card({
  algos,
  loading,
}: {
  algos: Algo500Summary[] | undefined;
  loading: boolean;
}) {
  const [selected, setSelected] = useState<SelectionValue>("all");
  const [comboOpen, setComboOpen] = useState(false);

  const options: Array<{ value: SelectionValue; label: string; hint: string }> = [
    { value: "all", label: "All Algorithms (Compare)", hint: "Side-by-side comparison" },
    ...(algos ?? []).map((a) => ({
      value: a.id as SelectionValue,
      label: a.name,
      hint: `${a.stakesLabel} · Risk ${a.maxRiskTk} Tk`,
    })),
  ];

  const activeLabel =
    options.find((o) => o.value === selected)?.label ?? "All Algorithms (Compare)";
  const selectedAlgo =
    selected === "all" ? null : algos?.find((a) => a.id === selected) ?? null;

  return (
    <Card
      className="animate-fade-in-up mb-8 border-white/10 bg-[#0b0b0b] transition-colors duration-300 hover:border-white/25"
      style={{ animationDelay: "145ms" }}
    >
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Layers className="h-4 w-4 text-white" />
              500 Tk Capital Algorithms (+100 Tk/day)
            </CardTitle>
            <CardDescription className="mt-1 text-xs">
              Live MongoDB simulation comparing all 500 Tk strategies (daily reset PnL &amp; zero-refill survival).
            </CardDescription>
          </div>

          <Popover open={comboOpen} onOpenChange={setComboOpen}>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={comboOpen}
                  size="sm"
                  className="w-full cursor-pointer justify-between font-mono text-xs sm:w-[240px]"
                >
                  <span className="truncate">{activeLabel}</span>
                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-60" />
                </Button>
              }
            />
            <PopoverContent className="w-[260px] p-0" align="end">
              <Command>
                <CommandInput placeholder="Filter algorithm..." className="h-8 text-xs" />
                <CommandList>
                  <CommandEmpty>No algorithm found.</CommandEmpty>
                  <CommandGroup>
                    {options.map((opt) => (
                      <CommandItem
                        key={opt.value}
                        value={`${opt.label} ${opt.hint}`}
                        onSelect={() => {
                          setSelected(opt.value);
                          setComboOpen(false);
                        }}
                        className="cursor-pointer"
                      >
                        <Check
                          className={`mr-2 h-3.5 w-3.5 shrink-0 ${
                            selected === opt.value ? "opacity-100" : "opacity-0"
                          }`}
                        />
                        <div className="flex flex-col">
                          <span className="font-mono text-xs font-medium">
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {opt.hint}
                          </span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
      </CardHeader>

      <CardContent>
        {loading && !algos ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : !algos || algos.length === 0 ? (
          <p className="text-xs text-muted-foreground">No simulation data available.</p>
        ) : selected === "all" ? (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/50">
            <Table>
              <TableHeader>
                <TableRow className="border-white/10 bg-white/[0.02] hover:bg-white/[0.02]">
                  <TableHead className="px-4 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    Algorithm
                  </TableHead>
                  <TableHead className="px-3 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Max Risk
                  </TableHead>
                  <TableHead className="px-3 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Win Days
                  </TableHead>
                  <TableHead className="px-3 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Daily-Reset PnL
                  </TableHead>
                  <TableHead className="px-3 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    No-Refill Bal
                  </TableHead>
                  <TableHead className="px-3 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Avg Bets/d
                  </TableHead>
                  <TableHead className="px-4 text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                    Details
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {algos.map((algo) => (
                  <TableRow
                    key={algo.id}
                    className="border-white/[0.06] hover:bg-white/[0.04]"
                  >
                    <TableCell className="whitespace-nowrap px-4 text-left">
                      <div className="font-mono text-xs font-semibold text-white">
                        {algo.name}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {algo.stakesLabel}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 text-center font-mono text-xs text-zinc-300">
                      {algo.maxRiskTk} Tk
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 text-center font-mono text-xs text-zinc-200">
                      {algo.winDays}/{algo.totalDays}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 text-center font-mono text-xs font-semibold text-white">
                      {algo.totalPnl >= 0 ? "+" : ""}
                      {algo.totalPnl.toLocaleString()} Tk
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 text-center">
                      <Badge
                        variant={algo.noRefillSurvived ? "secondary" : "outline"}
                        className="font-mono text-[10px]"
                      >
                        {algo.noRefillEndBal.toLocaleString()} Tk
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 text-center font-mono text-xs text-zinc-400">
                      {algo.avgBetsPerDay}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 text-center">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => setSelected(algo.id)}
                        className="cursor-pointer font-mono text-[10px]"
                      >
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : selectedAlgo ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-semibold tracking-tight text-white">
                  {selectedAlgo.totalPnl >= 0 ? "+" : ""}
                  {selectedAlgo.totalPnl.toLocaleString()} Tk
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  ({selectedAlgo.winDays}/{selectedAlgo.totalDays} win days)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <Badge variant="secondary">
                  No-Refill Bal: {selectedAlgo.noRefillEndBal.toLocaleString()} Tk
                </Badge>
                <Badge variant="outline">
                  Max Risk: {selectedAlgo.maxRiskTk} Tk
                </Badge>
                <Badge variant="outline">
                  Avg {selectedAlgo.avgBetsPerDay} bets/d ·{" "}
                  {selectedAlgo.avgTurnoverPerDay.toLocaleString()} Tk vol/d
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">
                {selectedAlgo.ruleSummary}{" "}
                <span className="font-mono text-zinc-300">
                  [{selectedAlgo.stakesLabel}]
                </span>
              </span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setSelected("all")}
                className="cursor-pointer font-mono text-[10px]"
              >
                Compare All
              </Button>
            </div>

            <ScrollArea className="max-h-56 rounded-xl border border-white/10 bg-black p-2.5">
              <div className="space-y-1">
                {selectedAlgo.days.map((day) => (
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
                            : day.outcome === "INCOMPLETE"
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
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

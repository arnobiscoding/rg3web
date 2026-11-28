import { createHash, randomUUID } from "node:crypto";
import { getWingoCollection } from "@/lib/mongodb";
import type { WingoRecord } from "@/lib/wingo";

const API_BASE_URL = "https://api.hgnicepayapi.com/api/webapi";

const COLOR_MAP: Record<string, string> = {
  "0": "red/violet",
  "1": "green",
  "2": "red",
  "3": "green",
  "4": "red",
  "5": "green/violet",
  "6": "red",
  "7": "green",
  "8": "red",
  "9": "green",
};

export type LogLevel = "INFO" | "WARN" | "ERROR" | "SUCCESS";
export type LogCallback = (level: LogLevel, message: string) => void;

export interface ScrapeOptions {
  totalPages?: number;
  pageSize?: number;
  untilExisting?: boolean;
  onLog?: LogCallback;
}

export interface ScrapeResult {
  added: number;
  modified: number;
  collected: number;
  validCount: number;
  latestPeriod: string | null;
  durationMs: number;
}

function nowUtcPlus6Iso(): string {
  const utcPlus6 = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return utcPlus6.toISOString().replace("Z", "+06:00");
}

function signPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = { ...payload };
  delete data.signature;
  delete data.timestamp;
  if (data.language === undefined) {
    data.language = 0;
  }
  data.random = randomUUID().replaceAll("-", "");

  const excluded = new Set(["signature", "track", "xosoBettingData"]);
  const filtered: Record<string, unknown> = {};
  for (const key of Object.keys(data).sort()) {
    const val = data[key];
    if (val !== null && val !== undefined && val !== "" && !excluded.has(key)) {
      filtered[key] = val === 0 ? 0 : val;
    }
  }

  const raw = JSON.stringify(filtered);
  data.signature = createHash("md5").update(raw, "utf8").digest("hex").toUpperCase();
  data.timestamp = Math.floor(Date.now() / 1000);
  return data;
}

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  Origin: "https://hgnice.bet",
  Referer: "https://hgnice.bet/",
  "Content-Type": "application/json;charset=UTF-8",
};

async function apiLogin(
  phoneNumber: string,
  password: string,
  log: LogCallback,
  maxRetries = 3
): Promise<string> {
  const username = phoneNumber.startsWith("880") ? phoneNumber : `880${phoneNumber}`;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      log("INFO", `Attempting API login (Attempt ${attempt}/${maxRetries})...`);
      const body = signPayload({
        username,
        pwd: password,
        phonetype: 0,
        logintype: "mobile",
        packId: "",
        deviceId: randomUUID().replaceAll("-", ""),
        pixelId: "",
        fbcId: "",
        fbc: "",
        fbp: "",
        adId: "",
      });

      const resp = await fetch(`${API_BASE_URL}/Login`, {
        method: "POST",
        headers: DEFAULT_HEADERS,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const payload = (await resp.json()) as {
        code?: number;
        msg?: string;
        data?: { token?: string; tokenHeader?: string };
      };

      if (payload.code !== 0) {
        throw new Error(`API login error code=${payload.code}: ${payload.msg}`);
      }

      const token = payload.data?.token;
      const tokenHeader = payload.data?.tokenHeader || "Bearer ";
      if (!token) {
        throw new Error("Login succeeded but no token returned.");
      }

      log("SUCCESS", "API login successful.");
      return `${tokenHeader}${token}`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log("ERROR", `API login failed: ${msg}`);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }

  throw new Error("API login failed after maximum retries.");
}

async function fetchWingoHistory(
  authHeader: string,
  totalPages: number,
  pageSize: number,
  stopAtPeriods: Set<string>,
  log: LogCallback
): Promise<WingoRecord[]> {
  const allRecords: WingoRecord[] = [];
  const seenPeriods = new Set<string>();
  let overlapSkipped = 0;

  for (let pageNo = 1; pageNo <= totalPages; pageNo++) {
    log("INFO", `Fetching page ${pageNo}/${totalPages} (pageSize=${pageSize})...`);
    const body = signPayload({
      pageSize,
      pageNo,
      typeId: 30,
    });

    const resp = await fetch(`${API_BASE_URL}/GetNoaverageEmerdList`, {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        Authorization: authHeader,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });

    if (!resp.ok) {
      throw new Error(`History API HTTP ${resp.status} on page ${pageNo}`);
    }

    const payload = (await resp.json()) as {
      code?: number;
      msg?: string;
      data?: { list?: Array<{ issueNumber?: string; number?: string | number }> };
    };

    if (payload.code !== 0) {
      throw new Error(
        `History API error on page ${pageNo}: code=${payload.code} msg=${payload.msg}`
      );
    }

    const rows = payload.data?.list ?? [];
    if (rows.length === 0) {
      log("INFO", `No rows returned on page ${pageNo}; stopping.`);
      break;
    }

    const scrapedAt = nowUtcPlus6Iso();
    let hitExisting = false;

    for (const row of rows) {
      const period = String(row.issueNumber ?? "").trim();
      const number = String(row.number ?? "").trim();
      if (!period || !number) continue;

      if (stopAtPeriods.has(period)) {
        hitExisting = true;
        break;
      }

      if (seenPeriods.has(period)) {
        overlapSkipped++;
        continue;
      }
      seenPeriods.add(period);

      allRecords.push({
        _id: period,
        period,
        number,
        color: COLOR_MAP[number] ?? "unknown",
        scraped_at: scrapedAt,
      });
    }

    if (hitExisting) {
      log("INFO", `Reached already-stored period on page ${pageNo}; stopping early.`);
      break;
    }
  }

  if (overlapSkipped > 0) {
    log("INFO", `Skipped ${overlapSkipped} overlapping page-boundary row(s).`);
  }
  log("INFO", `Finished fetching pages. Collected ${allRecords.length} unique new row(s).`);
  return allRecords;
}

function getValidPeriodPrefix(records: WingoRecord[], log: LogCallback): WingoRecord[] {
  if (records.length < 2) return records;

  for (let i = 0; i < records.length - 1; i++) {
    const curr = records[i].period;
    const next = records[i + 1].period;
    const currLast4 = Number.parseInt(curr.slice(-4), 10);
    const nextLast4 = Number.parseInt(next.slice(-4), 10);

    if (Number.isNaN(currLast4) || Number.isNaN(nextLast4)) {
      log("ERROR", `Invalid period format at index ${i}: ${curr} -> ${next}`);
      return records.slice(0, i + 1);
    }

    const diff = currLast4 - nextLast4;
    if (diff !== 1 && diff !== 2879 && diff !== -2879) {
      log("ERROR", `Period validation failed at index ${i}: ${curr} -> ${next} (diff=${diff})`);
      return records.slice(0, i + 1);
    }
  }

  return records;
}

export async function runMiniScraper(options: ScrapeOptions = {}): Promise<ScrapeResult> {
  const started = performance.now();
  const totalPages = Math.min(Math.max(options.totalPages ?? 5, 1), 20);
  const pageSize = Math.min(Math.max(options.pageSize ?? 100, 10), 100);
  const untilExisting = options.untilExisting ?? true;
  const log: LogCallback = options.onLog ?? (() => {});

  const phoneNumber = process.env.PHONE_NUMBER?.trim();
  const password = process.env.PASSWORD?.trim();
  if (!phoneNumber || !password) {
    throw new Error("Missing PHONE_NUMBER or PASSWORD in environment variables.");
  }

  log("INFO", "Mini scraper run started.");
  const collection = await getWingoCollection<WingoRecord>();
  log("INFO", "Connected to MongoDB successfully.");

  const authHeader = await apiLogin(phoneNumber, password, log);

  const stopAtPeriods = new Set<string>();
  if (untilExisting) {
    const latestDocs = await collection
      .find({}, { projection: { _id: 1 } })
      .sort({ _id: -1 })
      .limit(5)
      .toArray();
    for (const d of latestDocs) {
      if (d._id) stopAtPeriods.add(String(d._id));
    }
    if (latestDocs[0]?._id) {
      log("INFO", `Incremental mode enabled; will stop at stored period ${latestDocs[0]._id}.`);
    }
  }

  const allRecords = await fetchWingoHistory(
    authHeader,
    totalPages,
    pageSize,
    stopAtPeriods,
    log
  );

  if (untilExisting && allRecords.length === 0) {
    log("SUCCESS", "Database is already up to date (0 new records).");
    return {
      added: 0,
      modified: 0,
      collected: 0,
      validCount: 0,
      latestPeriod: null,
      durationMs: Math.round(performance.now() - started),
    };
  }

  log("INFO", "Validating period sequence...");
  const validRecords = getValidPeriodPrefix(allRecords, log);

  if (validRecords.length === 0) {
    throw new Error("Validation failed at the start. Mongo upload skipped.");
  }

  if (validRecords.length < allRecords.length) {
    log(
      "WARN",
      `Validation failed mid-sequence. Uploading valid prefix: ${validRecords.length}/${allRecords.length} records.`
    );
  } else {
    log("INFO", "Validation passed for all collected records.");
  }

  log("INFO", `Uploading ${validRecords.length} record(s) to MongoDB...`);
  const operations = validRecords.map((record) => ({
    updateOne: {
      filter: { _id: record._id },
      update: { $set: record },
      upsert: true,
    },
  }));

  const bulkResult = await collection.bulkWrite(operations, { ordered: false });
  const added = bulkResult.upsertedCount ?? 0;
  const modified = bulkResult.modifiedCount ?? 0;

  log(
    "SUCCESS",
    `Task Finished. Added ${added} new record(s) (updated ${modified} existing).`
  );

  return {
    added,
    modified,
    collected: allRecords.length,
    validCount: validRecords.length,
    latestPeriod: validRecords[0]?.period ?? null,
    durationMs: Math.round(performance.now() - started),
  };
}

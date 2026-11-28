# RG3 // WinGo Dataset Monitor

A monochrome Next.js dashboard for monitoring `Restless_Gambler.Wingo_Dataset` in MongoDB, inspecting 30-second period continuity, triggering live scrapes with streaming logs, and exploring digit trends and streak signals.

## Features

- **Last Scraper Run**: Live relative timestamp, exact local time, total row count, and latest drawn period/number.
- **Database Continuity Health**: Covered `_id` index scan across all records to detect missing 30-second slots (including multi-day & midnight rollovers), grading status as `HEALTHY`, `MINOR`, `DEGRADED`, or `CRITICAL` with an expandable gap inspector.
- **Scraper Control & Live Logs**: Dedicated terminal card with an `until-existing` toggle, double-click lock, and Server-Sent Events (SSE) log streaming animated via Magic UI's `TypingAnimation`.
- **Explorer Combobox Views**:
  - **Records**: $O(\log N)$ keyset/cursor-paginated table (`First / Prev / Next`), ascending/descending ID sort, and `25 / 50 / 100` page sizes.
  - **Trends**: Classic 2D WinGo digit chart (`0–9`) with an SVG connecting polyline, `10 / 50 / 100 / 200 / 500` row window selector, and per-digit `Missing`, `Avg missing`, `Frequency`, and `Max consecutive` stats.
  - **Metrics**: All-time `0–9` frequency bars, `Big vs Small`, `Red vs Green`, and `Violet (0 or 5)` distributions.
  - **Signals & Streaks**: Live `Size`, `Color`, and `Violet Drought` counters, all-time DB records, and the **Streak-6 Escape Sniper** status banner.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **UI**: Tailwind CSS v4, shadcn/ui (Base UI), Magic UI (`@magicui/typing-animation`), Lucide icons
- **Database**: MongoDB (`mongodb` Node.js driver with global client pooling)

## Environment Variables

Create `WEBAPP/rg3/.env.local` (and configure the same variables in Vercel for deployment):

```env
MONGO_URI=your_mongodb_connection_string
PHONE_NUMBER=your_wingo_phone_number
PASSWORD=your_wingo_password
# Optional: protects GET /api/scrape for external/Cloudflare cron triggers
CRON_SECRET=your_random_secret
```

## API Endpoints

| Route | Method | Description |
|---|---|---|
| `/api/health` | `GET` | Returns last scraper run, latest record, and full period continuity health |
| `/api/records` | `GET` | Keyset-paginated records (`?sort=desc\|asc&limit=50&cursor=...&direction=next\|prev`) |
| `/api/insights` | `GET` | Trends window, all-time digit metrics, and live streak signals (`?limit=10\|50\|100\|200\|500`) |
| `/api/scrape` | `POST` | Runs the TypeScript port of `mini_scraper` and streams SSE log events |
| `/api/scrape` | `GET` | Cron-friendly JSON trigger (checks `Authorization: Bearer $CRON_SECRET` when set) |

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build & Lint

```bash
npm run lint
npm run build
npm run start
```

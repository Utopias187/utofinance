# UtoFinance

A local-first personal finance planner. UtoFinance turns income, bills, budgets, savings goals and investment accounts into one monthly plan, projects it forward and lets you test what-if scenarios. Every calculation runs in a Rust engine compiled to WebAssembly, in your browser, with exact decimal arithmetic.

**Live app:** https://utofinance.vercel.app

[![CI](https://github.com/Utopias187/utofinance/actions/workflows/ci.yml/badge.svg)](https://github.com/Utopias187/utofinance/actions/workflows/ci.yml)

![Dashboard](docs/screenshots/dashboard.png)

| | |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Simulator](docs/screenshots/simulator.png) |
| ![Budget](docs/screenshots/budget.png) | ![Dashboard in dark mode](docs/screenshots/dashboard-dark.png) |

## Features

- **Income**: weekly, biweekly, twice-monthly, monthly, quarterly, annual and one-time pay. Tax, retirement, insurance and other deductions, as a percentage or a fixed amount, applied to each paycheck. Lists the months with an extra paycheck and includes a pay period converter.
- **Expenses**: recurring and one-time costs in 16 categories, marked essential or discretionary, with monthly averages and next due dates.
- **Budget**: monthly limits per category, checked against the bills due in a chosen month, plus a 50/30/20 breakdown.
- **Goals**: savings targets with monthly compounding, a projected finish date, and the smallest monthly contribution that meets a deadline.
- **Investments**: 401(k), 403(b), IRA, Roth IRA, HSA and brokerage accounts with employer match, expected return, a blended allocation, and 10, 20 and 30 year projections.
- **Simulator**: scenarios that change income or spending, add monthly costs or savings, pause income or add one-time events, compared month by month with the current plan.
- **Calendar**: paydays and bills on the dates they land.
- **Data**: stored in IndexedDB. JSON backup and restore, and CSV export.
- **Installable and offline**: installs as an app from Chrome, Edge and Safari, and every page works without a connection after the first visit.
- **Optional cloud sync**: Supabase email sign-in with one row per user, protected by row-level security.
- **Light and dark themes**, responsive layouts from phone to desktop, and keyboard and screen reader support. Every chart has a table view.

## How I built this

I needed a budget tool, I didn't want my finances leaving my device, and I wanted a real project to learn Rust and WebAssembly on.

**Decisions**

- **Rust for the math.** The [first version](https://github.com/Utopias187/utofinance/commit/eb18b4c) was TypeScript. It had to strip out floating-point noise whenever it rounded to a cent. The [Rust engine](https://github.com/Utopias187/utofinance/commit/aea2a70) uses exact decimals, so that workaround is gone. The cost is a 98 KiB download and a build that has to install Rust first.
- **One place for calculations.** The TypeScript math was deleted, not kept alongside the Rust, so the two can't disagree.
- **Savings goals are checked month by month.** The textbook formula ignores that interest is rounded every month, so it can come up a few cents short. Here it's only a first guess, which [`goals.rs`](crates/engine/src/goals.rs) raises a cent at a time until the real schedule reaches the goal.
- **Your device first.** The plan is saved in the browser. Cloud sync is optional and off by default.

**What went wrong**

- **Edits could be lost.** Saving waited 250 ms after each change, so a quick reload could drop the last one. Changes come from submitted forms, not keystrokes, so the wait had no benefit. [I removed it.](https://github.com/Utopias187/utofinance/commit/862c4dd)
- **Typos were accepted.** Typing `12.345` silently became `12.35`. [It's now refused with an explanation.](https://github.com/Utopias187/utofinance/commit/ee23d77)
- **Every page claimed to be the home page.** One shared setting told search engines that all the app pages were copies of the landing page. [Each page now has its own address.](https://github.com/Utopias187/utofinance/commit/f9286ef)

**AI tools:** they wrote roughly half of the code, and I wrote the other half. The same automated tests run on all of it.

## Tech stack

| Layer | Tools |
|---|---|
| Calculation engine | Rust 2024, `rust_decimal`, `serde` |
| Browser bindings | `wasm-bindgen`, `serde-wasm-bindgen` |
| Frontend | Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict) |
| UI | Tailwind CSS 4, shadcn/ui on Radix, Recharts, lucide icons |
| State and storage | zustand, zod, IndexedDB |
| Sync (optional) | Supabase Auth and Postgres |
| Testing | `cargo test`, Vitest, Playwright, axe-core |
| Delivery | GitHub Actions, Vercel |

## Architecture

```
utofinance/
├── crates/
│   ├── engine/          Pure Rust financial engine (no I/O, no wasm)
│   │   ├── src/         money, dates, schedule, income, expenses, goals,
│   │   │                growth, investments, cashflow, simulator, calendar, insights
│   │   └── tests/       Integration tests and the JSON contract with the frontend
│   └── wasm/            wasm-bindgen wrapper exposing the engine to JavaScript
├── packages/
│   └── engine-wasm/     Generated JS bindings and .wasm (built, not committed)
├── apps/
│   └── web/             Next.js app
│       ├── src/lib/engine    Typed wrapper around the WebAssembly module
│       ├── src/lib/store     zustand store, IndexedDB persistence, validation, backups
│       ├── src/lib/sync      Optional Supabase sync
│       ├── src/components    App shell, forms, charts, page views, landing page
│       └── e2e/              Playwright tests
├── supabase/migrations  SQL for the optional sync table
└── scripts/             wasm build, Vercel build, wasm-bindgen installer
```

All financial logic lives in `crates/engine`, and TypeScript never repeats a calculation. The frontend's job is to:

1. Keep the plan, a plain `FinanceData` object, in a zustand store, validate it with zod, and persist it to IndexedDB.
2. Copy the plan into WebAssembly memory once per change (`Engine.setData`).
3. Ask the engine for each view it needs, such as dashboard totals, budget rows, goal projections or a simulation, and render the result.

The shape of `FinanceData` is the contract between the two sides. `crates/engine/tests/serde_contract.rs` pins it from the Rust side, and a Vitest test checks that the sample data passes both the zod schema and the Rust deserializer.

The dashboard needs one boundary crossing (`dashboard()`), which returns the monthly plan, insights, upcoming events, six months of cash flow, goal projections and the portfolio projection together. The wasm module is about 286 KiB (98 KiB gzip). It loads once per session, and on the landing page only when the live preview scrolls into view.

## Financial calculation methods

Money is stored and exchanged as **integer cents**. Inside the engine it is a 96-bit `Decimal`, so binary floating point never touches an amount. Rates are basis points (1% = 100). Floating point is used only to display allocation percentages.

| Topic | Method |
|---|---|
| Rounding | Half away from zero, at explicit points: once per paycheck for deductions, once per month for interest, and once for each monthly average |
| Pay periods | Weekly = 52 a year, biweekly = 26, twice-monthly = 24 (15th and last day), monthly = 12, quarterly = 4, annual = 1 |
| Monthly average | Annual amount ÷ 12. For income, gross and each deduction are averaged separately and take-home is gross minus deductions, so the breakdown always adds up (this can differ by a cent from averaging take-home directly) |
| Calendar months | Actual pay and due dates within the month. Monthly dates on the 29th to 31st fall on the last day of shorter months |
| Extra paychecks | Months with more weekly or biweekly paydays than usual (5 and 3) |
| Compounding | Monthly rate = (1 + APY)^(1/12) − 1. Each month's interest is rounded to the cent, then the contribution is added |
| Required contribution | Annuity formula as a first estimate, then raised a cent at a time until the rounded month-by-month schedule reaches the target |
| Employer match | Employee contribution × match percentage |
| 50/30/20 | Needs, wants and savings as a share of take-home pay plus payroll retirement contributions |
| Payroll investing | Contributions marked "payroll deduction" are already out of gross pay and are not subtracted from take-home again |
| Simulation | Month by month from the cash on hand, using real paydays and due dates, scenario adjustments and one-time events |

Typed amounts accept `1,234.56`, `$80` or `-12.5`. A third decimal place is rejected rather than rounded.

## Getting started

Requirements: Node.js 22+, Rust via [rustup](https://rustup.rs) (the toolchain and wasm target come from `rust-toolchain.toml`), and the wasm-bindgen CLI at the version locked in `Cargo.lock`:

```bash
cargo install wasm-bindgen-cli --version 0.2.130 --locked
```

Then:

```bash
git clone https://github.com/Utopias187/utofinance.git
cd utofinance
npm install
npm run dev          # builds the wasm engine, then starts Next.js on http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run build:wasm` | Builds `crates/wasm` and generates `packages/engine-wasm/dist` (runs `wasm-opt` too if installed) |
| `npm run build` | wasm build, then the production Next.js build |
| `npm run lint` / `npm run typecheck` | ESLint, and `tsc --noEmit` after `next typegen` generates route types |
| `npm test` | Rust tests, then Vitest |
| `npm run e2e` | Playwright against a production server (run `npm run build` first) |

## Environment variables

Copy `apps/web/.env.example` to `apps/web/.env.local`. None of the variables are required.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata, the sitemap and Open Graph tags |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. Enables cloud sync |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon (public) key. Enables cloud sync |

To enable sync, create a Supabase project, run `supabase/migrations/0001_finance_snapshots.sql` in the SQL editor, enable email sign-in, and set the two variables. The anon key is designed to be public. Row-level security limits each user to their own row.

## Testing

- **Rust** (`cargo test`): unit and integration tests for money parsing and rounding, dates and leap years, every pay frequency, semimonthly and end-of-month schedules, deductions, extra-paycheck months, budgets, goals, compounding, investments, simulation and the JSON contract.
- **Vitest** (`apps/web`): loads the real `.wasm` in Node and checks results end to end: frequency conversions, multiple incomes, zero income and zero expenses, negative cash flow, one-time vs recurring expenses, goals, employer match, simulation with an income gap, calendar events and budget status. Also covers formatting, dates, store updates, IndexedDB persistence (including reloads, cross-tab updates and storage failures), backup import/export, CSV escaping, sync, the service worker (install, cache strategies, offline fallbacks and cleanup, run against an in-memory Cache Storage) and the install prompt. Coverage is enforced at 85% of lines and 80% of branches.
- **Playwright**: landing page and live preview, every app page, adding income and expenses through the forms, validation messages, data surviving a reload, backup export and re-import, budget editing, the simulator, a phone-sized viewport, the web app manifest, offline loading of pages never visited, and axe accessibility scans (WCAG 2.2 AA) of every page in light and dark mode.

GitHub Actions runs formatting, Clippy (native and `wasm32`), Rust tests, the wasm build, lint, typecheck, Vitest with coverage, the production build and Playwright on every push and pull request.

## Deployment

The app deploys to Vercel with **Root Directory** set to `apps/web`. `apps/web/vercel.json` runs `scripts/vercel-build.sh`, which:

1. Installs a minimal Rust toolchain (Vercel's build image has none).
2. Downloads the prebuilt wasm-bindgen release that matches `Cargo.lock`.
3. Builds the engine and then the Next.js app.

Every page is prerendered as static HTML, and pushes to `main` deploy automatically.

## Install and offline use

UtoFinance is an installable web app, so there is nothing to download from a store:

- **Chrome or Edge** (Windows, macOS, Linux, Android): the Install app button in the header, or the install icon in the address bar.
- **Safari on iPhone or iPad**: Share, then Add to Home Screen.
- **Safari on Mac**: File, then Add to Dock.

Settings shows the right steps for the current browser. The installed app opens in its own window and uses the same plan stored in that browser. On iPhone and iPad the home screen app has its own storage, separate from Safari, so move a plan across with a backup file.

Offline support comes from a service worker served at `/sw.js` (`apps/web/src/lib/pwa/service-worker.ts`). When it installs it caches every page plus the scripts, styles, fonts and wasm module they use. Hashed `/_next/static` files are served from the cache first; pages and everything else go to the network first and fall back to the cache. Each deployment gets its own cache, named after the Vercel deployment ID, and a new version takes over only after every open window is closed, so a running page never loses the files it was built with. Older caches are deleted when the new version activates.

## Privacy

- With sync off, which is the default, the plan never leaves the browser. There are no analytics, trackers or third-party scripts.
- Data loaded from storage, backups or the cloud is validated before use. A corrupt local copy is left untouched until you choose to restore a backup or start over.
- CSV exports prefix cells starting with `=`, `+`, `-` or `@` so spreadsheet apps never run them as formulas.
- Responses carry `nosniff`, `DENY` framing, a strict referrer policy and a restrictive permissions policy.

## Limitations

- Taxes are entered as percentages or fixed amounts per paycheck. Tax brackets are not calculated.
- Investment returns are a constant expected rate. There are no market-volatility or Monte Carlo projections.
- Sync is manual (upload or download a whole snapshot) and does not merge edits made on two devices.
- A single currency is used for display. Amounts are not converted between currencies.

## License

[MIT](LICENSE)

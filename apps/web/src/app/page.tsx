import { ArrowRight, CalendarDays, ChartPie, Cpu, Database, FlaskConical, Lock, Receipt, Target, TrendingUp, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LivePreview } from "@/components/landing/live-preview";
import { SiteHeader } from "@/components/landing/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FEATURES = [
  { icon: Wallet, title: "Income", text: "Weekly, biweekly, twice-monthly, monthly and annual pay, with taxes, retirement and insurance taken out per paycheck." },
  { icon: Receipt, title: "Expenses", text: "Recurring bills and one-time costs by category, marked essential or discretionary, with monthly averages." },
  { icon: ChartPie, title: "Budget", text: "Category limits checked against what is actually due each month, plus a 50/30/20 breakdown." },
  { icon: Target, title: "Goals", text: "Projected finish dates and the exact monthly amount needed to hit a deadline, interest included." },
  { icon: TrendingUp, title: "Investments", text: "401(k), IRA, HSA and brokerage projections with employer match and a blended allocation." },
  { icon: FlaskConical, title: "Simulator", text: "Raises, layoffs, new payments and one-time events played forward month by month for up to ten years." },
  { icon: CalendarDays, title: "Calendar", text: "Paydays and bills on the dates they land, including the months with a third biweekly paycheck." },
  { icon: Database, title: "Backups", text: "Export everything as JSON or CSV and import it on another device. No account required." },
];

const FAQ = [
  {
    q: "Where is my data stored?",
    a: "In your browser's IndexedDB on this device. UtoFinance has no server that receives your plan. If you choose to turn on cloud sync, one copy is stored in a Postgres database where row-level security limits access to your account.",
  },
  {
    q: "How accurate are the numbers?",
    a: "Money is stored as whole cents and calculated with 96-bit decimal arithmetic, never binary floating point. Rounding is explicit: deductions round per paycheck and interest rounds each month, half away from zero, the way a bank statement would.",
  },
  {
    q: "Why Rust and WebAssembly?",
    a: "Every calculation lives in one Rust crate with its own test suite. The browser runs that exact code compiled to WebAssembly, so there is no second copy of the math in JavaScript that could drift out of sync.",
  },
  {
    q: "How are biweekly paychecks turned into a monthly figure?",
    a: "A biweekly paycheck is paid 26 times a year, so the monthly average is 26 paychecks divided by 12. The calendar and simulator use the real paydays instead, which is how they find the two months a year with a third paycheck.",
  },
  {
    q: "Can I install it or use it offline?",
    a: "Yes. UtoFinance installs as an app from Chrome or Edge (the install icon in the address bar), from Safari on iPhone or iPad (Share, then Add to Home Screen) and from Safari on Mac (File, then Add to Dock). After your first visit every page works without a connection. Settings lists the steps for each browser.",
  },
  {
    q: "Is this financial advice?",
    a: "No. UtoFinance is a planning calculator. Investment projections assume a steady return and are not predictions.",
  },
  {
    q: "Does it cost anything?",
    a: "No. It is open source under the MIT license, with no ads, tracking or paid tier.",
  },
];

function Section({ id, eyebrow, title, text, children }: { id?: string; eyebrow: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 border-t py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="text-sm font-medium text-primary">{eyebrow}</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-balance">{title}</h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">{text}</p>
        {children}
      </div>
    </section>
  );
}

function Detail({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" /> Local-first. No sign-up.
            </p>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Know where every paycheck goes, to the cent.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              UtoFinance turns your income, bills, goals and investments into one monthly plan, then shows what happens if something changes. It runs entirely in your browser.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5 text-base">
                <Link href="/dashboard">
                  Launch app <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <a href={SITE.repo} target="_blank" rel="noopener noreferrer">View source</a>
              </Button>
            </div>
          </div>
          <LivePreview />
        </section>

        <Section id="features" eyebrow="Features" title="One plan covering income, spending, saving and what-ifs." text="Each part feeds the next: take-home pay sets the budget, the budget funds goals, and the simulator plays the whole plan forward.">
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-xl border bg-card p-5">
                <Icon className="size-5 text-primary" aria-hidden="true" />
                <h3 className="mt-3 font-medium">{title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section eyebrow="Income and expenses" title="Paychecks and bills on their real schedules." text="Pay frequency matters. Twenty-six biweekly paychecks are not the same as two a month, and a quarterly insurance premium should not surprise you.">
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Detail title="Deductions per paycheck" text="Percentage and fixed deductions are applied to each paycheck and rounded there, so take-home matches your pay stub." />
            <Detail title="Extra-paycheck months" text="Weekly and biweekly schedules produce a few months with an extra payday. UtoFinance lists them a year ahead." />
            <Detail title="Monthly averages that add up" text="Weekly, quarterly and annual costs are annualized, then divided by twelve, so totals reconcile across the year." />
          </div>
        </Section>

        <Section eyebrow="Planning and simulation" title="See the month you run short before it arrives." text="The simulator walks your plan forward month by month using actual paydays and due dates, starting from the cash you have today.">
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Detail title="Scenarios" text="Model a raise or pay cut, higher costs, a new monthly payment, a gap in income or a one-time expense." />
            <Detail title="Lowest balance" text="Each scenario reports its lowest cash point, the first month below zero and how many months stay negative." />
            <Detail title="Side by side" text="Compare any scenario against your current plan on one chart, or as a table of exact figures." />
          </div>
        </Section>

        <Section eyebrow="Goals" title="A finish date for every goal, and the amount to hit it sooner." text="Goals compound interest monthly. If a goal has a deadline, UtoFinance finds the smallest monthly contribution that reaches it, checked against the rounded month-by-month schedule.">
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Detail title="Emergency fund check" text="Three months of essential spending is calculated for you and compared against what you have saved." />
            <Detail title="Status at a glance" text="On track, behind, not funded or complete, each with a label, never color alone." />
            <Detail title="Investment growth" text="Ten, twenty and thirty year projections split into starting balance, contributions and growth." />
          </div>
        </Section>

        <Section id="privacy" eyebrow="Privacy and security" title="Your finances never leave your device unless you send them." text="There is no analytics, no tracking and no server that sees your plan.">
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Detail title="Stored locally" text="Your plan lives in IndexedDB in this browser and is validated every time it loads." />
            <Detail title="Optional sync" text="Cloud sync uses email sign-in and a single database row per user, protected by Postgres row-level security." />
            <Detail title="You hold the backups" text="Export to JSON or CSV at any time. CSV exports are escaped so spreadsheet apps never run imported text as formulas." />
          </div>
        </Section>

        <Section id="how-it-works" eyebrow="How it works" title="A Rust engine compiled to WebAssembly does the math." text="The interface is written in TypeScript and React. Every financial calculation happens in a single Rust crate, which is tested on its own and then compiled to WebAssembly for the browser.">
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border bg-card p-5">
              <Cpu className="size-5 text-primary" aria-hidden="true" />
              <h3 className="mt-3 font-medium">Decimal, not floating point</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">rust_decimal keeps 0.1 + 0.2 equal to 0.3. Amounts cross into JavaScript only as whole cents.</p>
            </div>
            <Detail title="One source of truth" text="The same functions back the dashboard, forms, previews and exports, so a number never differs between screens." />
            <Detail title="Small and fast" text="The engine is about 100 KB compressed, loads once and answers every query without a network request." />
          </div>
        </Section>

        <section id="faq" className="scroll-mt-20 border-t py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
            <Accordion type="single" collapsible className="mt-8">
              {FAQ.map((item) => (
                <AccordionItem key={item.q} value={item.q}>
                  <AccordionTrigger className="text-left text-base">{item.q}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        <section className="border-t py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Start with your next paycheck.</h2>
              <p className="mt-2 text-muted-foreground">No account. Load the sample household to look around first.</p>
            </div>
            <Button asChild size="lg" className="h-11 px-5 text-base">
              <Link href="/dashboard">
                Launch app <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo className="text-foreground" />
          <p>Planning tool, not financial advice. MIT licensed.</p>
          <a href={SITE.repo} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Source on GitHub</a>
        </div>
      </footer>
    </>
  );
}

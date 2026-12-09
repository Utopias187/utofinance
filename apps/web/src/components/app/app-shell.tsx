"use client";

import { AlertTriangle, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useEngine, useEngineError } from "@/lib/engine/engine-provider";
import { toMonthKey } from "@/lib/finance/calendar-dates";
import { useToday } from "@/lib/hooks/use-today";
import { useFinanceStore } from "@/lib/store/finance-store";
import { cn } from "cn";
import { APP_NAV } from "./nav";
import { PageSkeleton } from "./page-skeleton";
import { PlanContext, type PlanContextValue } from "./plan-context";
import { RecoveryScreen } from "./recovery-screen";
import { InstallButton } from "@/components/pwa/install-button";
import { ThemeToggle } from "./theme-toggle";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {APP_NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
              active && "bg-sidebar-accent text-sidebar-foreground",
            )}
          >
            <Icon className={cn("size-4", active && "text-primary")} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function StorageNotice() {
  const persistent = useFinanceStore((state) => state.persistent);
  const error = useFinanceStore((state) => state.error);
  const status = useFinanceStore((state) => state.status);
  const message =
    status === "ready" && error
      ? error
      : !persistent
        ? "This browser is not allowing local storage, so changes last only until you close the tab. Export a backup from Settings to keep them."
        : null;
  if (!message) return null;
  return (
    <div role="status" className="flex items-start gap-2 border-b bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

function ShellContent({ children }: { children: ReactNode }) {
  const engine = useEngine();
  const engineError = useEngineError();
  const today = useToday();
  const status = useFinanceStore((state) => state.status);
  const data = useFinanceStore((state) => state.data);

  const plan = useMemo<PlanContextValue | null>(
    () =>
      engine && today
        ? { engine, data, today, month: toMonthKey(today), currency: data.settings.currency }
        : null,
    [engine, data, today],
  );

  if (status === "error") return <RecoveryScreen />;
  if (engineError) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-xl border bg-card p-6">
        <h1 className="font-semibold">Calculations are unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">{engineError}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          UtoFinance needs WebAssembly, which every current browser supports. Reloading usually fixes a failed download.
        </p>
        <Button className="mt-4" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
  if (!plan) return <PageSkeleton />;
  return <PlanContext value={plan}>{children}</PlanContext>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
        <Link href="/" className="mb-6 px-3" aria-label="UtoFinance home">
          <Logo />
        </Link>
        <NavLinks />
        <p className="mt-auto px-3 text-xs leading-relaxed text-muted-foreground">
          Your plan is stored in this browser. Nothing leaves your device unless you turn on sync.
        </p>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 lg:justify-end">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar px-3 py-4">
              <SheetTitle className="mb-4 px-3">
                <Logo />
              </SheetTitle>
              <NavLinks onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <Link href="/" className="lg:hidden" aria-label="UtoFinance home">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <InstallButton variant="ghost" />
            <ThemeToggle />
          </div>
        </header>
        <StorageNotice />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <ShellContent>{children}</ShellContent>
        </main>
      </div>
    </div>
  );
}

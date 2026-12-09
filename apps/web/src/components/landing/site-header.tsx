import Link from "next/link";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Logo } from "@/components/brand/logo";
import { InstallButton } from "@/components/pwa/install-button";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

const LINKS = [
  { href: "#features", label: "Features" },
  { href: "#privacy", label: "Privacy" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="UtoFinance home">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="transition-colors hover:text-foreground">{l.label}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <a href={SITE.repo} target="_blank" rel="noopener noreferrer">GitHub</a>
          </Button>
          <InstallButton variant="ghost" className="hidden sm:inline-flex" />
          <ThemeToggle />
          <Button asChild size="lg" className="ml-1">
            <Link href="/dashboard">Launch app</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-xl border bg-card p-6">
      <h1 className="text-lg font-semibold">This page hit a problem</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your saved plan is not affected. Try again, or export a backup from Settings if it keeps happening.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Reference {error.digest}</p>}
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}

"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { localToday } from "@/lib/finance/calendar-dates";
import { emptyData } from "@/lib/store/defaults";
import { useFinanceStore } from "@/lib/store/finance-store";
import { recoverWith } from "@/lib/store/persistence";
import { buildSampleData } from "@/lib/store/sample-data";
import { MAX_IMPORT_BYTES, parseBackup } from "@/lib/store/transfer";

/** Shown when saved data exists but cannot be read; nothing is overwritten until the user chooses. */
export function RecoveryScreen() {
  const error = useFinanceStore((state) => state.error);
  const fileInput = useRef<HTMLInputElement>(null);

  const importFile = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) return toast.error("That file is too large to be a backup.");
    let text: string;
    try {
      text = await file.text();
    } catch {
      return toast.error("That file could not be read. Try choosing it again.");
    }
    const result = parseBackup(text);
    if (!result.ok) return toast.error(result.error);
    recoverWith(result.data);
    toast.success("Backup restored.");
  };

  return (
    <div role="alert" className="mx-auto max-w-lg rounded-xl border bg-card p-6">
      <h1 className="text-lg font-semibold">Your saved plan could not be opened</h1>
      <p className="mt-2 text-sm text-muted-foreground">{error}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        The stored copy is left untouched until you pick one of these options.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => fileInput.current?.click()}>Restore a backup</Button>
        <Button variant="outline" onClick={() => recoverWith(buildSampleData(localToday()))}>
          Start with sample data
        </Button>
        <Button variant="destructive" onClick={() => recoverWith(emptyData())}>
          Start empty
        </Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}

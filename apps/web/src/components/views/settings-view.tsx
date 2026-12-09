"use client";

import { Download, FileSpreadsheet, RotateCcw, Sparkles, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { usePlan } from "@/components/app/plan-context";
import { optionsFrom, SelectField, TextField } from "@/components/forms/form-kit";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { parseMoney } from "@/lib/engine/engine";
import { centsToInput } from "@/lib/finance/format";
import { SUPPORTED_CURRENCIES, type CurrencyCode, type FinanceData } from "@/lib/finance/types";
import { hasAnyData } from "@/lib/store/defaults";
import { useFinanceStore } from "@/lib/store/finance-store";
import { buildSampleData } from "@/lib/store/sample-data";
import { createBackup, MAX_IMPORT_BYTES, parseBackup, toCsv } from "@/lib/store/transfer";
import { CloudSyncCard } from "./cloud-sync-card";
import { InstallCard } from "./install-card";

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }));

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function ConfirmReplace({ trigger, title, description, action, onConfirm }: { trigger: React.ReactNode; title: string; description: string; action: string; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PreferencesCard() {
  const { data } = usePlan();
  const updateSettings = useFinanceStore((s) => s.updateSettings);
  const [balance, setBalance] = useState(centsToInput(data.settings.startingBalanceCents));
  const [error, setError] = useState<string>();

  const commitBalance = () => {
    const cents = parseMoney(balance);
    if (cents === null) return setError("Enter an amount like 2500.00");
    setError(undefined);
    if (cents !== data.settings.startingBalanceCents) {
      updateSettings({ startingBalanceCents: cents });
      toast.success("Starting balance saved.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <SelectField<CurrencyCode> id="set-currency" label="Currency" value={data.settings.currency} onChange={(currency) => updateSettings({ currency })} options={CURRENCY_OPTIONS} hint="Changes display only; amounts are not converted." />
        <SelectField
          id="set-week"
          label="Week starts on"
          value={String(data.settings.weekStartsOn) as "0" | "1"}
          onChange={(v) => updateSettings({ weekStartsOn: v === "1" ? 1 : 0 })}
          options={optionsFrom(["0", "1"] as const, { "0": "Sunday", "1": "Monday" })}
        />
        <div onBlur={commitBalance} onKeyDown={(e) => e.key === "Enter" && commitBalance()}>
          <TextField id="set-balance" label="Cash on hand today" inputMode="decimal" value={balance} onChange={setBalance} error={error} hint="Starting point for the simulator." />
        </div>
      </CardContent>
    </Card>
  );
}

function DataCard() {
  const { engine, data, today } = usePlan();
  const replaceData = useFinanceStore((s) => s.replaceData);
  const resetData = useFinanceStore((s) => s.resetData);
  const fileInput = useRef<HTMLInputElement>(null);
  const stamp = today;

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
    replaceData(result.data);
    toast.success("Backup imported. Your plan was replaced.");
  };

  const exportCsv = () => {
    const csv = toCsv(data, { incomes: engine.incomeSummaries(today), expenses: engine.expenseSummaries(today) });
    download(`utofinance-${stamp}.csv`, "text/csv", csv);
  };

  const load = (next: FinanceData, message: string) => {
    replaceData(next);
    toast.success(message);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your data</CardTitle>
        <CardDescription>
          Stored in this browser&apos;s IndexedDB. Backups are plain JSON you can keep anywhere and import on another device.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button onClick={() => download(`utofinance-backup-${stamp}.json`, "application/json", JSON.stringify(createBackup(data, new Date()), null, 2))}>
          <Download /> Export backup
        </Button>
        <Button variant="outline" onClick={exportCsv}>
          <FileSpreadsheet /> Export CSV
        </Button>
        <ConfirmReplace
          trigger={<Button variant="outline"><Upload /> Import backup</Button>}
          title="Replace your plan with a backup?"
          description="Everything currently in UtoFinance on this device is replaced by the backup's contents."
          action="Choose file"
          onConfirm={() => fileInput.current?.click()}
        />
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Backup file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = "";
          }}
        />
        {hasAnyData(data) ? (
          <ConfirmReplace
            trigger={<Button variant="outline"><Sparkles /> Load sample data</Button>}
            title="Replace your plan with sample data?"
            description="Your current plan on this device is replaced by a sample household. Export a backup first to keep it."
            action="Load sample"
            onConfirm={() => load(buildSampleData(today), "Sample data loaded.")}
          />
        ) : (
          <Button variant="outline" onClick={() => load(buildSampleData(today), "Sample data loaded.")}>
            <Sparkles /> Load sample data
          </Button>
        )}
        <ConfirmReplace
          trigger={<Button variant="destructive"><RotateCcw /> Erase everything</Button>}
          title="Erase your whole plan?"
          description="All income, expenses, budgets, goals, accounts and scenarios on this device are deleted. This cannot be undone without a backup."
          action="Erase"
          onConfirm={() => {
            resetData();
            toast.success("Your plan was erased.");
          }}
        />
      </CardContent>
    </Card>
  );
}

export function SettingsView() {
  return (
    <>
      <PageHeader title="Settings" description="Preferences, backups and optional cloud sync." />
      <div className="grid gap-6">
        <PreferencesCard />
        <DataCard />
        <InstallCard />
        <CloudSyncCard />
      </div>
    </>
  );
}

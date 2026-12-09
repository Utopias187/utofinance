"use client";

import { CircleCheck } from "lucide-react";
import { InstallButton, useInstallState } from "@/components/pwa/install-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const MANUAL_STEPS = [
  { browser: "Chrome or Edge", steps: "the install icon at the end of the address bar, or the menu, then Install UtoFinance" },
  { browser: "Safari on iPhone or iPad", steps: "Share, then Add to Home Screen" },
  { browser: "Safari on Mac", steps: "File, then Add to Dock" },
  { browser: "Firefox on Android", steps: "the menu, then Install" },
];

export function InstallCard() {
  const state = useInstallState();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Install the app</CardTitle>
        <CardDescription>
          Install UtoFinance to open it in its own window from your dock, start menu or home screen. It works offline once
          installed. On iPhone and iPad the installed app keeps its own copy of your plan, separate from Safari, so move it
          over with a backup.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state === "installed" ? (
          <p className="flex items-center gap-2 text-sm">
            <CircleCheck className="size-4 text-[var(--status-good)]" aria-hidden /> UtoFinance is installed on this device.
          </p>
        ) : state === "available" ? (
          <InstallButton size="default" />
        ) : (
          <ul className="grid gap-1.5 text-sm text-muted-foreground">
            {MANUAL_STEPS.map((item) => (
              <li key={item.browser}>
                <span className="font-medium text-foreground">{item.browser}:</span> {item.steps}.
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { MonitorDown } from "lucide-react";
import { useSyncExternalStore, type ComponentProps } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getInstallState, promptInstall, subscribeInstallState, type InstallState } from "@/lib/pwa/install-prompt";

const serverState = (): InstallState => "unavailable";

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribeInstallState, getInstallState, serverState);
}

/** Shows the browser's install dialog; renders nothing until the browser offers one. */
export function InstallButton(props: Omit<ComponentProps<typeof Button>, "onClick" | "children">) {
  const state = useInstallState();
  if (state !== "available") return null;
  const install = async () => {
    try {
      if (await promptInstall()) toast.success("UtoFinance is installed. Open it from your apps or home screen.");
    } catch {
      toast.error("The install dialog could not be opened. Use your browser's menu to install instead.");
    }
  };
  return (
    <Button variant="outline" size="sm" {...props} onClick={install}>
      <MonitorDown /> Install app
    </Button>
  );
}

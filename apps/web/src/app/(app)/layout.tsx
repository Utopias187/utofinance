import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppProviders>
      <AppShell>{children}</AppShell>
    </AppProviders>
  );
}

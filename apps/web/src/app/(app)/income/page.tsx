import type { Metadata } from "next";
import { IncomeView } from "@/components/views/income-view";

export const metadata: Metadata = { title: "Income", alternates: { canonical: "/income" } };

export default function Page() {
  return <IncomeView />;
}

import type { Metadata } from "next";
import { InvestmentsView } from "@/components/views/investments-view";

export const metadata: Metadata = { title: "Investments", alternates: { canonical: "/investments" } };

export default function Page() {
  return <InvestmentsView />;
}

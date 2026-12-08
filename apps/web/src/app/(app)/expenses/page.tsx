import type { Metadata } from "next";
import { ExpensesView } from "@/components/views/expenses-view";

export const metadata: Metadata = { title: "Expenses", alternates: { canonical: "/expenses" } };

export default function Page() {
  return <ExpensesView />;
}

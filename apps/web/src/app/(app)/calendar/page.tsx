import type { Metadata } from "next";
import { CalendarView } from "@/components/views/calendar-view";

export const metadata: Metadata = { title: "Calendar", alternates: { canonical: "/calendar" } };

export default function Page() {
  return <CalendarView />;
}

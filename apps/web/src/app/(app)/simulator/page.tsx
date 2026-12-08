import type { Metadata } from "next";
import { SimulatorView } from "@/components/views/simulator-view";

export const metadata: Metadata = { title: "Simulator", alternates: { canonical: "/simulator" } };

export default function Page() {
  return <SimulatorView />;
}

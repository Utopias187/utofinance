import type { StatusTone } from "@/components/app/status-badge";
import type { GoalStatus } from "@/lib/engine/results";

export const GOAL_STATUS: Record<GoalStatus, { tone: StatusTone; label: string }> = {
  complete: { tone: "good", label: "Complete" },
  "on-track": { tone: "good", label: "On track" },
  behind: { tone: "warning", label: "Behind" },
  "no-deadline": { tone: "neutral", label: "No deadline" },
  stalled: { tone: "critical", label: "Not funded" },
};

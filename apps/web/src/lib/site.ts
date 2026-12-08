export const SITE = {
  name: "UtoFinance",
  tagline: "Personal finance planning that stays on your device",
  description:
    "Plan income, expenses, budgets, goals and investments with exact decimal math. A Rust engine compiled to WebAssembly runs every calculation in your browser.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://utofinance.vercel.app",
  repo: "https://github.com/Utopias187/utofinance",
} as const;

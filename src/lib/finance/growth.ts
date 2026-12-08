import { bpsToDecimal, roundCents, type BasisPoints, type Cents } from "./money";

/**
 * Converts an effective annual rate into the equivalent monthly rate, so
 * twelve compounding months reproduce the annual figure exactly.
 */
export function monthlyRateFromAnnual(annualBps: BasisPoints): number {
  return Math.pow(1 + bpsToDecimal(annualBps), 1 / 12) - 1;
}

/** One month of growth: interest is credited and rounded, then the deposit lands. */
export function growOneMonth(balance: Cents, monthlyRate: number, deposit: Cents): Cents {
  return roundCents(balance * (1 + monthlyRate)) + deposit;
}

/** Rounds a fractional cent amount up so a payment is never a cent short. */
export function ceilCents(value: number): Cents {
  return Math.ceil(value - 1e-9);
}

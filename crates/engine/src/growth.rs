//! Compounding shared by savings goals and investment accounts.

use rust_decimal::MathematicalOps;
use rust_decimal::prelude::*;

use crate::money::{Bps, Cents, rate, to_cents, to_decimal};

/// Monthly rate equivalent to an effective annual rate: `(1 + r)^(1/12) - 1`,
/// so twelve compounding months reproduce the annual figure.
pub fn monthly_rate(annual_bps: Bps) -> Decimal {
    if annual_bps == 0 {
        return Decimal::ZERO;
    }
    let twelfth = Decimal::ONE / Decimal::from(12);
    (Decimal::ONE + rate(annual_bps)).powd(twelfth) - Decimal::ONE
}

/// One month: interest is credited and rounded to the cent, then the deposit lands.
pub fn grow_one_month(balance: Cents, monthly_rate: Decimal, deposit: Cents) -> Cents {
    to_cents(to_decimal(balance) * (Decimal::ONE + monthly_rate)) + deposit
}

pub fn balance_after(start: Cents, monthly_rate: Decimal, deposit: Cents, months: u32) -> Cents {
    (0..months).fold(start, |balance, _| grow_one_month(balance, monthly_rate, deposit))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn twelve_months_match_the_annual_rate() {
        let monthly = monthly_rate(500);
        assert_eq!(balance_after(1_000_000, monthly, 0, 12), 1_050_000);
        let seven = monthly_rate(700);
        assert!((balance_after(1_000_000, seven, 0, 12) - 1_070_000).abs() <= 1);
    }

    #[test]
    fn zero_and_negative_rates() {
        assert_eq!(monthly_rate(0), Decimal::ZERO);
        assert_eq!(balance_after(10_000, monthly_rate(0), 500, 4), 12_000);
        assert!(balance_after(1_000_000, monthly_rate(-1_000), 0, 12) < 1_000_000);
    }
}

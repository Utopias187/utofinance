//! Money is exchanged as whole cents (`i64`) and computed as [`Decimal`].
//!
//! Rounding policy: every value that leaves a calculation as money is rounded
//! to the cent, half away from zero (`0.005 -> 0.01`, `-0.005 -> -0.01`).
//! Rounding happens at well-defined points only: per-paycheck deductions,
//! monthly averages, and each month's interest credit.

use rust_decimal::RoundingStrategy;
use rust_decimal::prelude::*;

pub type Cents = i64;
/// Rates in basis points: 1% = 100 bps.
pub type Bps = i64;

pub const ROUNDING: RoundingStrategy = RoundingStrategy::MidpointAwayFromZero;
const BPS_SCALE: u32 = 4;
/// Ten billion currency units: an input ceiling far inside `i64` and JS safe integers.
pub const MAX_ABS_CENTS: Cents = 1_000_000_000_000;

pub fn to_decimal(cents: Cents) -> Decimal {
    Decimal::new(cents, 2)
}

/// Rounds a decimal amount to whole cents using [`ROUNDING`].
pub fn to_cents(amount: Decimal) -> Cents {
    let rounded = amount.round_dp_with_strategy(2, ROUNDING);
    (rounded * Decimal::ONE_HUNDRED).to_i64().expect("amounts are bounded well inside i64")
}

pub fn rate(bps: Bps) -> Decimal {
    Decimal::new(bps, BPS_SCALE)
}

pub fn apply_rate(amount: Cents, bps: Bps) -> Cents {
    to_cents(to_decimal(amount) * rate(bps))
}

/// `part / whole` in basis points, or `None` when `whole` is zero.
pub fn ratio_bps(part: Cents, whole: Cents) -> Option<Bps> {
    if whole == 0 {
        return None;
    }
    let ratio = Decimal::from(part) / Decimal::from(whole) * Decimal::from(10_000);
    ratio.round_dp_with_strategy(0, ROUNDING).to_i64()
}

/// Divides an amount evenly, rounding the quotient to the cent.
pub fn divide(amount: Cents, divisor: i64) -> Cents {
    to_cents(to_decimal(amount) / Decimal::from(divisor))
}

/// Parses user-entered money such as `"1,234.56"`, `"$80"` or `"-12.5"`.
///
/// Grouping separators, spaces and common currency symbols are ignored.
/// More than two decimals, exponents and anything else that is not a plain
/// decimal amount are rejected, so a typo never becomes a different number.
pub fn parse_money(input: &str) -> Option<Cents> {
    let cleaned: String = input.trim().chars().filter(|c| !matches!(c, ',' | ' ' | '$' | '€' | '£')).collect();
    let unsigned = cleaned.strip_prefix('-').unwrap_or(&cleaned);
    let (whole, fraction) = unsigned.split_once('.').unwrap_or((unsigned, ""));
    let all_digits = |s: &str| s.chars().all(|c| c.is_ascii_digit());
    if (whole.is_empty() && fraction.is_empty()) || !all_digits(whole) || !all_digits(fraction) {
        return None;
    }
    // Typed amounts with a third decimal are refused rather than silently rounded.
    if whole.len() > 13 || fraction.len() > 2 {
        return None;
    }
    let value = Decimal::from_str(&cleaned).ok()?;
    Some(to_cents(value))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounds_half_away_from_zero() {
        assert_eq!(to_cents(Decimal::new(5, 3)), 1);
        assert_eq!(to_cents(Decimal::new(-5, 3)), -1);
        assert_eq!(to_cents(Decimal::new(1_004, 3)), 100);
        assert_eq!(to_cents(Decimal::new(-26, 3)), -3);
    }

    #[test]
    fn decimal_math_is_exact() {
        // 0.1 + 0.2 is exactly 0.3 in decimal arithmetic.
        assert_eq!(to_cents(to_decimal(10) + to_decimal(20)), 30);
        // 1.005 rounds up, unlike in binary floating point.
        assert_eq!(to_cents(Decimal::new(1_005, 3)), 101);
    }

    #[test]
    fn applies_rates() {
        assert_eq!(apply_rate(100_000, 750), 7_500);
        assert_eq!(apply_rate(333, 5_000), 167);
        assert_eq!(apply_rate(-333, 5_000), -167);
        assert_eq!(apply_rate(0, 2_200), 0);
    }

    #[test]
    fn ratios_and_division() {
        assert_eq!(ratio_bps(25, 100), Some(2_500));
        assert_eq!(ratio_bps(1, 3), Some(3_333));
        assert_eq!(ratio_bps(10, 0), None);
        assert_eq!(divide(100_000, 3), 33_333);
        assert_eq!(divide(5, 2), 3);
    }

    #[test]
    fn parses_money() {
        let cases = [
            ("1,234.56", 123_456),
            ("$80", 8_000),
            ("12.5", 1_250),
            (".75", 75),
            ("0", 0),
            ("-12.34", -1_234),
            (" 1 000.10 ", 100_010),
            ("€7", 700),
        ];
        for (input, expected) in cases {
            assert_eq!(parse_money(input), Some(expected), "{input}");
        }
    }

    #[test]
    fn rejects_invalid_money() {
        for input in ["", "-", ".", "abc", "1.2.3", "12a", "1e5", "--1", "99999999999999", "0.005", "19.999"] {
            assert_eq!(parse_money(input), None, "{input}");
        }
    }
}

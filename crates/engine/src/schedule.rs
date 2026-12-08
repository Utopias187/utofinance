//! Recurrence rules and frequency conversion.

use rust_decimal::Decimal;

use crate::dates::{Date, MonthKey};
use crate::model::{Frequency, Scheduled};
use crate::money::{Cents, to_cents, to_decimal};

/// Semimonthly pay lands on the 15th and the last day of each month.
pub const SEMIMONTHLY_PAY_DAY: u32 = 15;

impl Frequency {
    /// Standard payroll conventions: 52 weekly, 26 biweekly, 24 semimonthly periods.
    /// `None` for one-time items, which have no annual rate.
    pub fn periods_per_year(self) -> Option<i64> {
        match self {
            Self::Weekly => Some(52),
            Self::Biweekly => Some(26),
            Self::Semimonthly => Some(24),
            Self::Monthly => Some(12),
            Self::Quarterly => Some(4),
            Self::Annual => Some(1),
            Self::Once => None,
        }
    }
}

/// Annual total of a recurring amount; zero for one-time amounts.
pub fn annualize(amount: Cents, frequency: Frequency) -> Cents {
    frequency.periods_per_year().map_or(0, |periods| amount * periods)
}

/// Average monthly amount: the annual total divided by 12, rounded once.
pub fn monthly_equivalent(amount: Cents, frequency: Frequency) -> Cents {
    to_cents(to_decimal(annualize(amount, frequency)) / Decimal::from(12))
}

/// Converts a per-period amount between recurring frequencies via the annual total.
/// Returns `None` if either frequency is one-time.
pub fn convert_amount(amount: Cents, from: Frequency, to: Frequency) -> Option<Cents> {
    let from_periods = from.periods_per_year()?;
    let to_periods = to.periods_per_year()?;
    Some(to_cents(to_decimal(amount * from_periods) / Decimal::from(to_periods)))
}

/// Ceiling division for a non-negative numerator.
fn ceil_div(numerator: i64, step: i64) -> i64 {
    (numerator + step - 1) / step
}

fn day_steps(anchor: Date, step: i64, from: Date, to: Date) -> Vec<Date> {
    let anchor_day = anchor.day_number();
    let (first, last) = (from.day_number(), to.day_number());
    let skipped = ceil_div((first - anchor_day).max(0), step);
    (0..).map(|i| anchor_day + (skipped + i) * step).take_while(|day| *day <= last).map(Date::from_day_number).collect()
}

fn month_steps(anchor: Date, step: i64, from: Date, to: Date) -> Vec<Date> {
    let anchor_index = anchor.month_key().index();
    let first_index = from.month_key().index();
    let last_index = to.month_key().index();
    let offset = ceil_div((first_index - anchor_index).max(0), step);
    (0..)
        .map(|i| anchor_index + (offset + i) * step)
        .take_while(|index| *index <= last_index)
        .map(|index| {
            let month = MonthKey::from_index(index);
            Date::clamped(month.year, month.month, anchor.day)
        })
        .filter(|date| *date >= from && *date <= to)
        .collect()
}

fn semimonthly(from: Date, to: Date) -> Vec<Date> {
    let (first, last) = (from.month_key().index(), to.month_key().index());
    (first..=last)
        .map(MonthKey::from_index)
        .flat_map(|month| [Date::clamped(month.year, month.month, SEMIMONTHLY_PAY_DAY), month.last_day()])
        .filter(|date| *date >= from && *date <= to)
        .collect()
}

/// Every date in `[from, to]` on which the schedule occurs, in order.
pub fn occurrences_between(item: &impl Scheduled, from: Date, to: Date) -> Vec<Date> {
    let start = item.start_date();
    let range_start = from.max(start);
    let range_end = item.end_date().map_or(to, |end| to.min(end));
    if range_start > range_end {
        return Vec::new();
    }
    match item.frequency() {
        Frequency::Once if start >= from => vec![start],
        Frequency::Once => Vec::new(),
        Frequency::Weekly => day_steps(start, 7, range_start, range_end),
        Frequency::Biweekly => day_steps(start, 14, range_start, range_end),
        Frequency::Semimonthly => semimonthly(range_start, range_end),
        Frequency::Monthly => month_steps(start, 1, range_start, range_end),
        Frequency::Quarterly => month_steps(start, 3, range_start, range_end),
        Frequency::Annual => month_steps(start, 12, range_start, range_end),
    }
}

pub fn occurrences_in_month(item: &impl Scheduled, month: MonthKey) -> Vec<Date> {
    occurrences_between(item, month.first_day(), month.last_day())
}

pub fn count_in_month(item: &impl Scheduled, month: MonthKey) -> i64 {
    occurrences_in_month(item, month).len() as i64
}

/// The first occurrence on or after `on_or_after`, looking at most ~13 months ahead.
pub fn next_occurrence(item: &impl Scheduled, on_or_after: Date) -> Option<Date> {
    occurrences_between(item, on_or_after, on_or_after.add_days(400)).into_iter().next()
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Rule {
        frequency: Frequency,
        start: Date,
        end: Option<Date>,
    }

    impl Scheduled for Rule {
        fn frequency(&self) -> Frequency {
            self.frequency
        }
        fn start_date(&self) -> Date {
            self.start
        }
        fn end_date(&self) -> Option<Date> {
            self.end
        }
    }

    fn d(value: &str) -> Date {
        Date::parse(value).unwrap()
    }

    fn m(value: &str) -> MonthKey {
        MonthKey::parse(value).unwrap()
    }

    fn rule(frequency: Frequency, start: &str) -> Rule {
        Rule { frequency, start: d(start), end: None }
    }

    fn dates(values: &[&str]) -> Vec<Date> {
        values.iter().map(|value| d(value)).collect()
    }

    #[test]
    fn converts_to_monthly_averages() {
        assert_eq!(monthly_equivalent(100_000, Frequency::Weekly), 433_333);
        assert_eq!(monthly_equivalent(200_000, Frequency::Biweekly), 433_333);
        assert_eq!(monthly_equivalent(200_000, Frequency::Semimonthly), 400_000);
        assert_eq!(monthly_equivalent(400_000, Frequency::Monthly), 400_000);
        assert_eq!(monthly_equivalent(300_000, Frequency::Quarterly), 100_000);
        assert_eq!(monthly_equivalent(6_000_000, Frequency::Annual), 500_000);
        assert_eq!(monthly_equivalent(100_000, Frequency::Once), 0);
        assert_eq!(annualize(100_000, Frequency::Semimonthly), 2_400_000);
    }

    #[test]
    fn converts_between_frequencies() {
        use Frequency::*;
        assert_eq!(convert_amount(100_000, Weekly, Biweekly), Some(200_000));
        assert_eq!(convert_amount(6_000_000, Annual, Semimonthly), Some(250_000));
        assert_eq!(convert_amount(100, Monthly, Weekly), Some(23));
        assert_eq!(convert_amount(100, Once, Weekly), None);
    }

    #[test]
    fn biweekly_from_anchor() {
        let schedule = rule(Frequency::Biweekly, "2026-01-02");
        assert_eq!(occurrences_in_month(&schedule, m("2026-01")), dates(&["2026-01-02", "2026-01-16", "2026-01-30"]));
        assert_eq!(occurrences_in_month(&schedule, m("2026-02")), dates(&["2026-02-13", "2026-02-27"]));
        assert!(occurrences_in_month(&schedule, m("2025-12")).is_empty());
    }

    #[test]
    fn weekly_five_paycheck_months() {
        let schedule = rule(Frequency::Weekly, "2026-01-02");
        assert_eq!(count_in_month(&schedule, m("2026-05")), 5);
        assert_eq!(count_in_month(&schedule, m("2026-06")), 4);
    }

    #[test]
    fn semimonthly_fifteenth_and_last_day() {
        let schedule = rule(Frequency::Semimonthly, "2026-01-01");
        assert_eq!(occurrences_in_month(&schedule, m("2028-02")), dates(&["2028-02-15", "2028-02-29"]));
        let late_start = rule(Frequency::Semimonthly, "2026-03-20");
        assert_eq!(occurrences_in_month(&late_start, m("2026-03")), dates(&["2026-03-31"]));
    }

    #[test]
    fn monthly_dates_clamp_to_short_months() {
        let schedule = rule(Frequency::Monthly, "2026-01-31");
        assert_eq!(
            occurrences_between(&schedule, d("2026-01-01"), d("2026-04-30")),
            dates(&["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"])
        );
    }

    #[test]
    fn quarterly_and_annual() {
        let quarterly = rule(Frequency::Quarterly, "2026-02-10");
        assert_eq!(
            occurrences_between(&quarterly, d("2026-01-01"), d("2026-12-31")),
            dates(&["2026-02-10", "2026-05-10", "2026-08-10", "2026-11-10"])
        );
        let annual = rule(Frequency::Annual, "2024-02-29");
        assert_eq!(
            occurrences_between(&annual, d("2025-01-01"), d("2028-12-31")),
            dates(&["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"])
        );
    }

    #[test]
    fn one_time_and_end_dates() {
        let once = rule(Frequency::Once, "2026-06-15");
        assert_eq!(occurrences_in_month(&once, m("2026-06")), dates(&["2026-06-15"]));
        assert!(occurrences_in_month(&once, m("2026-07")).is_empty());
        assert!(occurrences_between(&once, d("2026-06-16"), d("2026-12-31")).is_empty());

        let ending = Rule { end: Some(d("2026-03-04")), ..rule(Frequency::Monthly, "2026-01-05") };
        assert_eq!(
            occurrences_between(&ending, d("2026-01-01"), d("2026-12-31")),
            dates(&["2026-01-05", "2026-02-05"])
        );
    }

    #[test]
    fn next_occurrence_lookup() {
        let schedule = rule(Frequency::Monthly, "2026-01-20");
        assert_eq!(next_occurrence(&schedule, d("2026-03-21")), Some(d("2026-04-20")));
        assert_eq!(next_occurrence(&rule(Frequency::Once, "2026-01-01"), d("2026-02-01")), None);
    }
}

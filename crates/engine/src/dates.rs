//! Calendar dates without time or zone. Arithmetic runs on day numbers
//! (days since 1970-01-01), so daylight-saving changes can never shift a
//! payday or due date.

use std::fmt;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Date {
    pub year: i32,
    pub month: u32,
    pub day: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DateError(pub String);

impl fmt::Display for DateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for DateError {}

pub fn is_leap_year(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

pub fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        2 if is_leap_year(year) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

impl Date {
    pub fn new(year: i32, month: u32, day: u32) -> Result<Self, DateError> {
        if !(1..=12).contains(&month) || day == 0 || day > days_in_month(year, month) {
            return Err(DateError(format!("invalid date {year:04}-{month:02}-{day:02}")));
        }
        Ok(Self { year, month, day })
    }

    /// The given day of the month, clamped to the month's length (31 -> Feb 28).
    pub fn clamped(year: i32, month: u32, day: u32) -> Self {
        Self { year, month, day: day.min(days_in_month(year, month)) }
    }

    pub fn parse(value: &str) -> Result<Self, DateError> {
        let invalid = || DateError(format!("expected YYYY-MM-DD, got {value:?}"));
        let bytes = value.as_bytes();
        if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
            return Err(invalid());
        }
        let number = |range: std::ops::Range<usize>| -> Result<u32, DateError> {
            let part = &value[range];
            if !part.bytes().all(|b| b.is_ascii_digit()) {
                return Err(invalid());
            }
            part.parse().map_err(|_| invalid())
        };
        Self::new(number(0..4)? as i32, number(5..7)?, number(8..10)?)
    }

    /// Days since 1970-01-01 (Howard Hinnant's `days_from_civil`).
    pub fn day_number(self) -> i64 {
        let year = i64::from(self.year) - i64::from(self.month <= 2);
        let era = year.div_euclid(400);
        let year_of_era = year - era * 400;
        let month_index = i64::from((self.month + 9) % 12);
        let day_of_year = (153 * month_index + 2) / 5 + i64::from(self.day) - 1;
        let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
        era * 146_097 + day_of_era - 719_468
    }

    pub fn from_day_number(days: i64) -> Self {
        let shifted = days + 719_468;
        let era = shifted.div_euclid(146_097);
        let day_of_era = shifted - era * 146_097;
        let year_of_era = (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
        let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
        let month_index = (5 * day_of_year + 2) / 153;
        let day = (day_of_year - (153 * month_index + 2) / 5 + 1) as u32;
        let month = if month_index < 10 { month_index + 3 } else { month_index - 9 } as u32;
        let year = (year_of_era + era * 400 + i64::from(month <= 2)) as i32;
        Self { year, month, day }
    }

    pub fn add_days(self, days: i64) -> Self {
        Self::from_day_number(self.day_number() + days)
    }

    pub fn days_until(self, other: Self) -> i64 {
        other.day_number() - self.day_number()
    }

    /// 0 = Sunday ... 6 = Saturday.
    pub fn weekday(self) -> u32 {
        (self.day_number() + 4).rem_euclid(7) as u32
    }

    pub fn month_key(self) -> MonthKey {
        MonthKey { year: self.year, month: self.month }
    }
}

impl fmt::Display for Date {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }
}

impl TryFrom<String> for Date {
    type Error = DateError;
    fn try_from(value: String) -> Result<Self, Self::Error> {
        Self::parse(&value)
    }
}

impl From<Date> for String {
    fn from(value: Date) -> Self {
        value.to_string()
    }
}

/// A calendar month, serialized as `YYYY-MM`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct MonthKey {
    pub year: i32,
    pub month: u32,
}

impl MonthKey {
    pub fn parse(value: &str) -> Result<Self, DateError> {
        Date::parse(&format!("{value}-01"))
            .map(Date::month_key)
            .map_err(|_| DateError(format!("expected YYYY-MM, got {value:?}")))
    }

    /// Months since year 0, for stepping and differences.
    pub fn index(self) -> i64 {
        i64::from(self.year) * 12 + i64::from(self.month) - 1
    }

    pub fn from_index(index: i64) -> Self {
        Self { year: index.div_euclid(12) as i32, month: (index.rem_euclid(12) + 1) as u32 }
    }

    pub fn add_months(self, months: i64) -> Self {
        Self::from_index(self.index() + months)
    }

    pub fn months_until(self, other: Self) -> i64 {
        other.index() - self.index()
    }

    pub fn first_day(self) -> Date {
        Date { year: self.year, month: self.month, day: 1 }
    }

    pub fn last_day(self) -> Date {
        Date { year: self.year, month: self.month, day: days_in_month(self.year, self.month) }
    }
}

impl fmt::Display for MonthKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:04}-{:02}", self.year, self.month)
    }
}

impl TryFrom<String> for MonthKey {
    type Error = DateError;
    fn try_from(value: String) -> Result<Self, Self::Error> {
        Self::parse(&value)
    }
}

impl From<MonthKey> for String {
    fn from(value: MonthKey) -> Self {
        value.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(value: &str) -> Date {
        Date::parse(value).unwrap()
    }

    #[test]
    fn validates_dates() {
        assert!(Date::parse("2024-02-29").is_ok());
        assert!(Date::parse("2026-02-29").is_err());
        assert!(Date::parse("2100-02-29").is_err());
        assert!(Date::parse("2026-13-01").is_err());
        assert!(Date::parse("2026-1-01").is_err());
        assert!(Date::parse("2026-01-+1").is_err());
        assert!(MonthKey::parse("2026-00").is_err());
    }

    #[test]
    fn round_trips_day_numbers() {
        assert_eq!(d("1970-01-01").day_number(), 0);
        assert_eq!(d("1969-12-31").day_number(), -1);
        for value in ["1600-03-01", "1999-12-31", "2000-02-29", "2026-12-08", "2400-12-31"] {
            assert_eq!(Date::from_day_number(d(value).day_number()), d(value));
        }
    }

    #[test]
    fn adds_days_across_boundaries() {
        assert_eq!(d("2026-12-30").add_days(3), d("2027-01-02"));
        assert_eq!(d("2024-03-01").add_days(-1), d("2024-02-29"));
        assert_eq!(d("2026-01-01").days_until(d("2027-01-01")), 365);
        assert_eq!(d("2026-03-08").add_days(1), d("2026-03-09"));
    }

    #[test]
    fn weekdays() {
        assert_eq!(d("2024-01-01").weekday(), 1);
        assert_eq!(d("2026-12-06").weekday(), 0);
        assert_eq!(d("1969-12-31").weekday(), 3);
    }

    #[test]
    fn month_arithmetic() {
        let november = MonthKey::parse("2026-11").unwrap();
        assert_eq!(november.add_months(3).to_string(), "2027-02");
        assert_eq!(MonthKey::parse("2026-01").unwrap().add_months(-1).to_string(), "2025-12");
        assert_eq!(november.months_until(MonthKey::parse("2027-03").unwrap()), 4);
        assert_eq!(MonthKey::parse("2028-02").unwrap().last_day(), d("2028-02-29"));
        assert_eq!(Date::clamped(2026, 2, 31), d("2026-02-28"));
    }
}

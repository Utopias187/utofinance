//! Paychecks, payroll deductions and income timing.

use serde::Serialize;

use crate::dates::MonthKey;
use crate::model::{DeductionAmount, DeductionKind, Frequency, IncomeSource};
use crate::money::{Cents, apply_rate};
use crate::schedule::{count_in_month, monthly_equivalent};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct DeductionTotals {
    pub tax: Cents,
    pub retirement: Cents,
    pub insurance: Cents,
    pub other: Cents,
}

impl DeductionTotals {
    pub fn total(&self) -> Cents {
        self.tax + self.retirement + self.insurance + self.other
    }

    fn add(&mut self, kind: DeductionKind, amount: Cents) {
        match kind {
            DeductionKind::Tax => self.tax += amount,
            DeductionKind::Retirement => self.retirement += amount,
            DeductionKind::Insurance => self.insurance += amount,
            DeductionKind::Other => self.other += amount,
        }
    }

    fn map(&self, f: impl Fn(Cents) -> Cents) -> Self {
        Self { tax: f(self.tax), retirement: f(self.retirement), insurance: f(self.insurance), other: f(self.other) }
    }

    fn plus(&self, other: &Self) -> Self {
        Self {
            tax: self.tax + other.tax,
            retirement: self.retirement + other.retirement,
            insurance: self.insurance + other.insurance,
            other: self.other + other.other,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PayBreakdown {
    pub gross: Cents,
    pub deductions: DeductionTotals,
    pub total_deductions: Cents,
    pub net: Cents,
}

impl PayBreakdown {
    fn from_parts(gross: Cents, deductions: DeductionTotals) -> Self {
        let total_deductions = deductions.total();
        Self { gross, deductions, total_deductions, net: gross - total_deductions }
    }

    pub fn combine<'a>(items: impl IntoIterator<Item = &'a PayBreakdown>) -> Self {
        let (gross, deductions) =
            items.into_iter().fold((0, DeductionTotals::default()), |(gross, deductions), item| {
                (gross + item.gross, deductions.plus(&item.deductions))
            });
        Self::from_parts(gross, deductions)
    }
}

pub fn deduction_amount(amount: &DeductionAmount, gross: Cents) -> Cents {
    match *amount {
        DeductionAmount::Fixed { amount_cents } => amount_cents,
        DeductionAmount::Percent { rate_bps } => apply_rate(gross, rate_bps),
    }
}

/// One paycheck: percentage deductions are rounded to the cent per paycheck,
/// which is how payroll systems withhold them.
pub fn paycheck(source: &IncomeSource) -> PayBreakdown {
    let mut deductions = DeductionTotals::default();
    for deduction in &source.deductions {
        deductions.add(deduction.kind, deduction_amount(&deduction.amount, source.gross_cents));
    }
    PayBreakdown::from_parts(source.gross_cents, deductions)
}

/// Average month for a recurring source. Each component is averaged on its own
/// and net is derived from the rounded parts, so displayed figures always add up.
pub fn monthly_average(source: &IncomeSource) -> PayBreakdown {
    if source.frequency == Frequency::Once {
        return PayBreakdown::default();
    }
    let per_paycheck = paycheck(source);
    let to_monthly = |amount| monthly_equivalent(amount, source.frequency);
    PayBreakdown::from_parts(to_monthly(per_paycheck.gross), per_paycheck.deductions.map(to_monthly))
}

pub fn total_monthly_average(sources: &[IncomeSource]) -> PayBreakdown {
    let averages: Vec<_> = sources.iter().map(monthly_average).collect();
    PayBreakdown::combine(&averages)
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthIncome {
    pub paychecks: i64,
    #[serde(flatten)]
    pub pay: PayBreakdown,
}

/// Income actually received in a calendar month, counting each pay date.
pub fn income_for_month(sources: &[IncomeSource], month: MonthKey) -> MonthIncome {
    let mut paychecks = 0;
    let mut gross = 0;
    let mut deductions = DeductionTotals::default();
    for source in sources {
        let count = count_in_month(source, month);
        if count == 0 {
            continue;
        }
        let per_paycheck = paycheck(source);
        paychecks += count;
        gross += per_paycheck.gross * count;
        deductions = deductions.plus(&per_paycheck.deductions.map(|amount| amount * count));
    }
    MonthIncome { paychecks, pay: PayBreakdown::from_parts(gross, deductions) }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtraPaycheckMonth {
    pub income_id: String,
    pub month: MonthKey,
    pub paychecks: i64,
    pub extra_net: Cents,
}

/// Paychecks a weekly or biweekly earner receives in an ordinary month.
fn typical_paychecks(frequency: Frequency) -> Option<i64> {
    match frequency {
        Frequency::Weekly => Some(4),
        Frequency::Biweekly => Some(2),
        _ => None,
    }
}

/// Months within the window where a weekly or biweekly source pays more often
/// than usual (five weekly or three biweekly paychecks).
pub fn extra_paycheck_months(source: &IncomeSource, from: MonthKey, months: u32) -> Vec<ExtraPaycheckMonth> {
    let Some(typical) = typical_paychecks(source.frequency) else {
        return Vec::new();
    };
    let net = paycheck(source).net;
    (0..i64::from(months))
        .map(|offset| from.add_months(offset))
        .filter_map(|month| {
            let paychecks = count_in_month(source, month);
            (paychecks > typical).then(|| ExtraPaycheckMonth {
                income_id: source.id.clone(),
                month,
                paychecks,
                extra_net: (paychecks - typical) * net,
            })
        })
        .collect()
}

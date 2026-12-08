//! Month-by-month cash projections for "what if" scenarios.

use serde::Serialize;

use crate::cashflow::month_cash_flow;
use crate::dates::MonthKey;
use crate::model::{FinanceData, Scenario};
use crate::money::{Cents, apply_rate, divide};

pub const MAX_HORIZON_MONTHS: u32 = 120;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct SimulationPoint {
    pub month: MonthKey,
    pub income: Cents,
    pub expenses: Cents,
    pub savings: Cents,
    pub events: Cents,
    pub net: Cents,
    /// Cash on hand at month end.
    pub cash: Cents,
    /// Running total moved into goals and investments.
    pub saved: Cents,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SimulationSummary {
    pub ending_cash: Cents,
    pub lowest_cash: Cents,
    pub lowest_cash_month: Option<MonthKey>,
    pub first_negative_month: Option<MonthKey>,
    pub negative_months: u32,
    pub total_saved: Cents,
    pub average_net: Cents,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SimulationResult {
    pub points: Vec<SimulationPoint>,
    pub summary: SimulationSummary,
}

fn with_change(amount: Cents, change_bps: i64) -> Cents {
    amount + apply_rate(amount, change_bps)
}

fn interrupted(scenario: Option<&Scenario>, offset: u32) -> bool {
    scenario
        .and_then(|s| s.income_interruption)
        .is_some_and(|gap| offset >= gap.start_offset && offset < gap.start_offset.saturating_add(gap.months))
}

/// Projects cash month by month from today's balance. Without a scenario this
/// is the baseline plan; a scenario layers changes, an income interruption and
/// one-off events over the same real pay dates and due dates.
pub fn simulate(data: &FinanceData, scenario: Option<&Scenario>, start: MonthKey, horizon: u32) -> SimulationResult {
    let months = horizon.clamp(1, MAX_HORIZON_MONTHS);
    let mut cash = data.settings.starting_balance_cents;
    let mut saved = 0;
    let mut points = Vec::with_capacity(months as usize);

    for offset in 0..months {
        let month = start.add_months(i64::from(offset));
        let base = month_cash_flow(data, month);
        let income = if interrupted(scenario, offset) {
            0
        } else {
            with_change(base.income.pay.net, scenario.map_or(0, |s| s.income_change_bps))
        };
        let expenses = with_change(base.expenses.total, scenario.map_or(0, |s| s.expense_change_bps))
            + scenario.map_or(0, |s| s.extra_monthly_expense_cents);
        let savings = base.savings + scenario.map_or(0, |s| s.extra_monthly_savings_cents);
        let events: Cents = scenario
            .map(|s| s.events.iter().filter(|e| e.month_offset == offset).map(|e| e.amount_cents).sum())
            .unwrap_or(0);
        let net = income - expenses - savings + events;
        cash += net;
        saved += savings;
        points.push(SimulationPoint { month, income, expenses, savings, events, net, cash, saved });
    }

    let summary = summarize(&points);
    SimulationResult { points, summary }
}

fn summarize(points: &[SimulationPoint]) -> SimulationSummary {
    let lowest = points.iter().min_by_key(|point| point.cash);
    let negative: Vec<_> = points.iter().filter(|point| point.cash < 0).collect();
    let last = points.last();
    let total_net: Cents = points.iter().map(|point| point.net).sum();
    SimulationSummary {
        ending_cash: last.map_or(0, |p| p.cash),
        lowest_cash: lowest.map_or(0, |p| p.cash),
        lowest_cash_month: lowest.map(|p| p.month),
        first_negative_month: negative.first().map(|p| p.month),
        negative_months: negative.len() as u32,
        total_saved: last.map_or(0, |p| p.saved),
        average_net: if points.is_empty() { 0 } else { divide(total_net, points.len() as i64) },
    }
}

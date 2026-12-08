//! Savings goal timelines and required contributions.

use rust_decimal::prelude::*;
use serde::Serialize;

use crate::dates::MonthKey;
use crate::growth::{balance_after, grow_one_month, monthly_rate};
use crate::model::Goal;
use crate::money::{Bps, Cents, ratio_bps, to_decimal};

/// Fifty years; slower goals are reported as unreachable.
pub const MAX_GOAL_MONTHS: u32 = 600;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum GoalStatus {
    Complete,
    OnTrack,
    Behind,
    NoDeadline,
    Stalled,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalProjection {
    pub goal_id: String,
    pub remaining: Cents,
    pub progress_bps: Bps,
    /// Months of contributions needed: 0 when funded, `None` when never.
    pub months_to_goal: Option<u32>,
    pub projected_month: Option<MonthKey>,
    pub months_until_deadline: Option<i64>,
    /// Monthly contribution that reaches the target by its deadline.
    pub required_monthly: Option<Cents>,
    pub status: GoalStatus,
}

pub fn months_to_reach(saved: Cents, target: Cents, contribution: Cents, apy_bps: Bps) -> Option<u32> {
    if saved >= target {
        return Some(0);
    }
    let rate = monthly_rate(apy_bps);
    let mut balance = saved;
    (1..=MAX_GOAL_MONTHS).find(|_| {
        balance = grow_one_month(balance, rate, contribution);
        balance >= target
    })
}

/// Level monthly deposit that grows `saved` to `target` in `months` months.
///
/// Starts from the annuity formula, then nudges up by single cents until the
/// cent-rounded month-by-month schedule actually reaches the target.
pub fn required_monthly_contribution(saved: Cents, target: Cents, months: i64, apy_bps: Bps) -> Cents {
    let remaining = target - saved;
    if remaining <= 0 {
        return 0;
    }
    if months <= 0 {
        return remaining;
    }
    let months = u32::try_from(months).unwrap_or(MAX_GOAL_MONTHS).min(MAX_GOAL_MONTHS);
    let rate = monthly_rate(apy_bps);
    let estimate = if rate.is_zero() {
        to_decimal(remaining) / Decimal::from(months)
    } else {
        let growth = (Decimal::ONE + rate).powu(u64::from(months));
        (to_decimal(target) - to_decimal(saved) * growth) * rate / (growth - Decimal::ONE)
    };
    let mut payment = ceil_cents(estimate).max(0);
    while balance_after(saved, rate, payment, months) < target {
        payment += 1;
    }
    payment
}

/// Rounds up to the next cent so a payment is never short.
fn ceil_cents(amount: Decimal) -> Cents {
    (amount * Decimal::ONE_HUNDRED).ceil().to_i64().unwrap_or(0)
}

pub fn project(goal: &Goal, current_month: MonthKey) -> GoalProjection {
    let remaining = (goal.target_cents - goal.saved_cents).max(0);
    let progress_bps = ratio_bps(goal.saved_cents, goal.target_cents).unwrap_or(10_000).min(10_000);
    let months_to_goal =
        months_to_reach(goal.saved_cents, goal.target_cents, goal.monthly_contribution_cents, goal.apy_bps);
    let months_until_deadline = goal.target_date.map(|date| current_month.months_until(date.month_key()));
    let required_monthly = months_until_deadline
        .map(|months| required_monthly_contribution(goal.saved_cents, goal.target_cents, months, goal.apy_bps));

    let status = match (remaining, months_to_goal, months_until_deadline) {
        (0, _, _) => GoalStatus::Complete,
        (_, None, _) => GoalStatus::Stalled,
        (_, Some(_), None) => GoalStatus::NoDeadline,
        (_, Some(needed), Some(available)) if i64::from(needed) <= available => GoalStatus::OnTrack,
        _ => GoalStatus::Behind,
    };

    GoalProjection {
        goal_id: goal.id.clone(),
        remaining,
        progress_bps,
        months_to_goal,
        projected_month: months_to_goal.map(|months| current_month.add_months(i64::from(months))),
        months_until_deadline,
        required_monthly,
        status,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct BalancePoint {
    pub month: MonthKey,
    pub balance: Cents,
}

/// Month-end balances until the target is reached or `months` have passed.
pub fn balance_series(goal: &Goal, current_month: MonthKey, months: u32) -> Vec<BalancePoint> {
    let rate = monthly_rate(goal.apy_bps);
    let mut balance = goal.saved_cents;
    let mut points = vec![BalancePoint { month: current_month, balance }];
    for offset in 1..=months {
        if balance >= goal.target_cents {
            break;
        }
        balance = grow_one_month(balance, rate, goal.monthly_contribution_cents).min(goal.target_cents);
        points.push(BalancePoint { month: current_month.add_months(i64::from(offset)), balance });
    }
    points
}

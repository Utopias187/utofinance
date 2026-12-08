//! Monthly cash flow, budgets and the 50/30/20 split.

use serde::Serialize;

use crate::dates::MonthKey;
use crate::expenses::{Basis, ExpenseTotals, summarize};
use crate::income::{MonthIncome, PayBreakdown, income_for_month, total_monthly_average};
use crate::investments::employer_match;
use crate::model::{BudgetLimit, ExpenseCategory, FinanceData, FundedBy};
use crate::money::{Bps, Cents, apply_rate, ratio_bps};

/// Planned monthly transfers to goals that are not yet funded.
pub fn goal_contributions(data: &FinanceData) -> Cents {
    data.goals
        .iter()
        .filter(|goal| goal.saved_cents < goal.target_cents)
        .map(|goal| goal.monthly_contribution_cents)
        .sum()
}

/// Investment deposits paid from take-home cash; payroll-funded ones are already withheld.
pub fn cash_investing(data: &FinanceData) -> Cents {
    data.investments
        .iter()
        .filter(|account| account.funded_by == FundedBy::Cash)
        .map(|account| account.monthly_contribution_cents)
        .sum()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyPlan {
    pub income: PayBreakdown,
    pub expenses: ExpenseTotals,
    pub goal_contributions: Cents,
    pub cash_investing: Cents,
    pub employer_match: Cents,
    /// Goals, cash investing and payroll retirement deductions combined.
    pub total_savings: Cents,
    /// Take-home pay left after expenses, goals and cash investing.
    pub free_cash_flow: Cents,
    /// Total savings as a share of gross income.
    pub savings_rate_bps: Option<Bps>,
}

/// A typical month, with every recurring item at its average monthly amount.
pub fn monthly_plan(data: &FinanceData) -> MonthlyPlan {
    let income = total_monthly_average(&data.incomes);
    let expenses = summarize(&data.expenses, Basis::MonthlyAverage);
    let goals = goal_contributions(data);
    let cash = cash_investing(data);
    let total_savings = goals + cash + income.deductions.retirement;
    MonthlyPlan {
        free_cash_flow: income.net - expenses.total - goals - cash,
        savings_rate_bps: ratio_bps(total_savings, income.gross),
        employer_match: data.investments.iter().map(employer_match).sum(),
        goal_contributions: goals,
        cash_investing: cash,
        total_savings,
        income,
        expenses,
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthCashFlow {
    pub month: MonthKey,
    pub income: MonthIncome,
    pub expenses: ExpenseTotals,
    /// Goal contributions plus cash-funded investing.
    pub savings: Cents,
    pub net: Cents,
}

/// A specific calendar month, using real pay dates and due dates.
pub fn month_cash_flow(data: &FinanceData, month: MonthKey) -> MonthCashFlow {
    let income = income_for_month(&data.incomes, month);
    let expenses = summarize(&data.expenses, Basis::InMonth(month));
    let savings = goal_contributions(data) + cash_investing(data);
    let net = income.pay.net - expenses.total - savings;
    MonthCashFlow { month, income, expenses, savings, net }
}

pub fn cash_flow_range(data: &FinanceData, start: MonthKey, months: u32) -> Vec<MonthCashFlow> {
    (0..i64::from(months)).map(|offset| month_cash_flow(data, start.add_months(offset))).collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum BudgetStatus {
    Under,
    Near,
    Over,
    Unbudgeted,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetRow {
    pub category: ExpenseCategory,
    pub limit: Option<Cents>,
    pub planned: Cents,
    pub remaining: Option<Cents>,
    pub used_bps: Option<Bps>,
    pub status: BudgetStatus,
}

/// Share of a limit at which a category is flagged as close to it.
pub const NEAR_LIMIT_BPS: Bps = 9_000;

pub fn budget_rows(limits: &[BudgetLimit], planned: &ExpenseTotals) -> Vec<BudgetRow> {
    let mut categories: Vec<ExpenseCategory> = limits.iter().map(|limit| limit.category).collect();
    categories.extend(planned.by_category.keys().copied());
    categories.sort();
    categories.dedup();

    let mut rows: Vec<BudgetRow> = categories
        .into_iter()
        .map(|category| {
            let spent = planned.by_category.get(&category).copied().unwrap_or(0);
            let limit = limits.iter().find(|limit| limit.category == category).map(|l| l.monthly_limit_cents);
            let Some(limit) = limit else {
                return BudgetRow {
                    category,
                    limit: None,
                    planned: spent,
                    remaining: None,
                    used_bps: None,
                    status: BudgetStatus::Unbudgeted,
                };
            };
            let used_bps = if limit == 0 { (spent == 0).then_some(0) } else { ratio_bps(spent, limit) };
            let status = if spent > limit {
                BudgetStatus::Over
            } else if limit > 0 && used_bps.is_some_and(|used| used >= NEAR_LIMIT_BPS) {
                BudgetStatus::Near
            } else {
                BudgetStatus::Under
            };
            BudgetRow { category, limit: Some(limit), planned: spent, remaining: Some(limit - spent), used_bps, status }
        })
        .collect();
    rows.sort_by(|a, b| b.planned.cmp(&a.planned).then(a.category.cmp(&b.category)));
    rows
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleBucket {
    pub actual: Cents,
    pub target: Cents,
    pub actual_bps: Option<Bps>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FiftyThirtyTwenty {
    /// Take-home pay with payroll retirement added back: the base the rule applies to.
    pub base: Cents,
    pub needs: RuleBucket,
    pub wants: RuleBucket,
    pub savings: RuleBucket,
    pub unassigned: Cents,
}

pub fn fifty_thirty_twenty(plan: &MonthlyPlan) -> FiftyThirtyTwenty {
    let base = plan.income.net + plan.income.deductions.retirement;
    let bucket = |actual: Cents, target_bps: Bps| RuleBucket {
        actual,
        target: apply_rate(base, target_bps),
        actual_bps: ratio_bps(actual, base),
    };
    FiftyThirtyTwenty {
        base,
        needs: bucket(plan.expenses.essential, 5_000),
        wants: bucket(plan.expenses.discretionary, 3_000),
        savings: bucket(plan.total_savings, 2_000),
        unassigned: plan.free_cash_flow,
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetReport {
    pub month: MonthKey,
    pub rows: Vec<BudgetRow>,
    pub total_limit: Cents,
    pub total_planned: Cents,
    pub rule: FiftyThirtyTwenty,
}

/// Budget limits against what falls due in `month`, plus the typical-month 50/30/20 split.
pub fn budget_report(data: &FinanceData, month: MonthKey) -> BudgetReport {
    let planned = summarize(&data.expenses, Basis::InMonth(month));
    BudgetReport {
        month,
        rows: budget_rows(&data.budgets, &planned),
        total_limit: data.budgets.iter().map(|limit| limit.monthly_limit_cents).sum(),
        total_planned: planned.total,
        rule: fifty_thirty_twenty(&monthly_plan(data)),
    }
}

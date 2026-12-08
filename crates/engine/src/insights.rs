//! Notable conditions in a plan, returned as data for the UI to phrase.

use serde::Serialize;

use crate::cashflow::{BudgetStatus, MonthlyPlan, budget_rows};
use crate::dates::MonthKey;
use crate::income::extra_paycheck_months;
use crate::model::{ExpenseCategory, FinanceData, GoalKind};
use crate::money::Cents;

/// Recommended emergency cushion, in months of essential spending.
pub const EMERGENCY_FUND_MONTHS: i64 = 3;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Insight {
    Empty,
    NegativeCashFlow { shortfall: Cents },
    Unassigned { amount: Cents },
    OverBudget { categories: Vec<ExpenseCategory> },
    EmergencyFund { cushion: Cents, saved: Option<Cents> },
    ExtraPaycheck { income_id: String, income_name: String, month: MonthKey, paychecks: i64, extra_net: Cents },
}

pub fn insights(data: &FinanceData, plan: &MonthlyPlan, current_month: MonthKey) -> Vec<Insight> {
    if data.incomes.is_empty() && data.expenses.is_empty() {
        return vec![Insight::Empty];
    }
    let mut found = Vec::new();

    if plan.free_cash_flow < 0 {
        found.push(Insight::NegativeCashFlow { shortfall: -plan.free_cash_flow });
    } else if plan.income.net > 0 && plan.free_cash_flow > 0 {
        found.push(Insight::Unassigned { amount: plan.free_cash_flow });
    }

    let over: Vec<_> = budget_rows(&data.budgets, &plan.expenses)
        .into_iter()
        .filter(|row| row.status == BudgetStatus::Over)
        .map(|row| row.category)
        .collect();
    if !over.is_empty() {
        found.push(Insight::OverBudget { categories: over });
    }

    let cushion = plan.expenses.essential * EMERGENCY_FUND_MONTHS;
    let emergency = data.goals.iter().find(|goal| goal.kind == GoalKind::Emergency);
    if plan.expenses.essential > 0 && emergency.is_none_or(|goal| goal.saved_cents < cushion) {
        found.push(Insight::EmergencyFund { cushion, saved: emergency.map(|goal| goal.saved_cents) });
    }

    for income in &data.incomes {
        if let Some(next) = extra_paycheck_months(income, current_month, 12).into_iter().next() {
            found.push(Insight::ExtraPaycheck {
                income_id: income.id.clone(),
                income_name: income.name.clone(),
                month: next.month,
                paychecks: next.paychecks,
                extra_net: next.extra_net,
            });
        }
    }
    found
}

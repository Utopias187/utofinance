//! Expense totals by month, essentials and category.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::dates::MonthKey;
use crate::model::{Expense, ExpenseCategory};
use crate::money::Cents;
use crate::schedule::{count_in_month, monthly_equivalent};

/// How an expense is valued for a summary.
#[derive(Debug, Clone, Copy)]
pub enum Basis {
    /// Recurring costs at their average monthly amount; one-time costs excluded.
    MonthlyAverage,
    /// Costs that actually fall due in the given month, one-time costs included.
    InMonth(MonthKey),
}

impl Basis {
    pub fn amount(self, expense: &Expense) -> Cents {
        match self {
            Self::MonthlyAverage => monthly_equivalent(expense.amount_cents, expense.frequency),
            Self::InMonth(month) => expense.amount_cents * count_in_month(expense, month),
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExpenseTotals {
    pub total: Cents,
    pub essential: Cents,
    pub discretionary: Cents,
    pub by_category: BTreeMap<ExpenseCategory, Cents>,
}

pub fn summarize(expenses: &[Expense], basis: Basis) -> ExpenseTotals {
    let mut totals = ExpenseTotals::default();
    for expense in expenses {
        let amount = basis.amount(expense);
        if amount == 0 {
            continue;
        }
        *totals.by_category.entry(expense.category).or_default() += amount;
        if expense.essential {
            totals.essential += amount;
        } else {
            totals.discretionary += amount;
        }
    }
    totals.total = totals.essential + totals.discretionary;
    totals
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct CategoryShare {
    pub category: ExpenseCategory,
    pub amount: Cents,
}

/// Categories with spending, largest first.
pub fn category_shares(totals: &ExpenseTotals) -> Vec<CategoryShare> {
    let mut shares: Vec<_> = totals
        .by_category
        .iter()
        .filter(|(_, amount)| **amount > 0)
        .map(|(category, amount)| CategoryShare { category: *category, amount: *amount })
        .collect();
    shares.sort_by(|a, b| b.amount.cmp(&a.amount).then(a.category.cmp(&b.category)));
    shares
}

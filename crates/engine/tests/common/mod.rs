#![allow(dead_code)]

use utofinance_engine::dates::{Date, MonthKey};
use utofinance_engine::model::*;

pub fn d(value: &str) -> Date {
    Date::parse(value).unwrap()
}

pub fn m(value: &str) -> MonthKey {
    MonthKey::parse(value).unwrap()
}

pub fn income(id: &str, gross_cents: i64, frequency: Frequency, start: &str) -> IncomeSource {
    IncomeSource {
        id: id.into(),
        name: id.into(),
        gross_cents,
        frequency,
        start_date: d(start),
        end_date: None,
        deductions: Vec::new(),
    }
}

pub fn deduction(id: &str, kind: DeductionKind, amount: DeductionAmount) -> Deduction {
    Deduction { id: id.into(), name: id.into(), kind, amount }
}

pub fn percent(rate_bps: i64) -> DeductionAmount {
    DeductionAmount::Percent { rate_bps }
}

pub fn fixed(amount_cents: i64) -> DeductionAmount {
    DeductionAmount::Fixed { amount_cents }
}

pub fn expense(id: &str, amount_cents: i64, category: ExpenseCategory, frequency: Frequency, start: &str) -> Expense {
    Expense {
        id: id.into(),
        name: id.into(),
        amount_cents,
        category,
        frequency,
        start_date: d(start),
        end_date: None,
        essential: true,
        autopay: false,
    }
}

pub fn rent() -> Expense {
    expense("rent", 150_000, ExpenseCategory::Housing, Frequency::Monthly, "2026-01-01")
}

pub fn goal(target_cents: i64, saved_cents: i64, monthly: i64) -> Goal {
    Goal {
        id: "goal".into(),
        name: "Emergency fund".into(),
        kind: GoalKind::Emergency,
        target_cents,
        saved_cents,
        monthly_contribution_cents: monthly,
        target_date: None,
        apy_bps: 0,
    }
}

pub fn account(balance_cents: i64, monthly: i64) -> InvestmentAccount {
    InvestmentAccount {
        id: "account".into(),
        name: "Brokerage".into(),
        account_type: AccountType::Brokerage,
        balance_cents,
        monthly_contribution_cents: monthly,
        funded_by: FundedBy::Cash,
        employer_match_bps: 0,
        expected_return_bps: 0,
        allocation: Allocation { stocks: 80, bonds: 15, cash: 5 },
    }
}

pub fn data() -> FinanceData {
    FinanceData::default()
}

pub fn empty_scenario() -> Scenario {
    Scenario {
        id: "s".into(),
        name: "Scenario".into(),
        horizon_months: 24,
        income_change_bps: 0,
        expense_change_bps: 0,
        extra_monthly_expense_cents: 0,
        extra_monthly_savings_cents: 0,
        income_interruption: None,
        events: Vec::new(),
    }
}

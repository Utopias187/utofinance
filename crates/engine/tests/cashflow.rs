mod common;

use common::*;
use utofinance_engine::cashflow::*;
use utofinance_engine::expenses::{Basis, category_shares, summarize};
use utofinance_engine::model::{BudgetLimit, DeductionKind, Expense, ExpenseCategory, Frequency, FundedBy};

fn salary() -> utofinance_engine::model::IncomeSource {
    let mut source = income("salary", 300_000, Frequency::Semimonthly, "2026-01-01");
    source.deductions = vec![
        deduction("tax", DeductionKind::Tax, percent(2_000)),
        deduction("401k", DeductionKind::Retirement, fixed(20_000)),
    ];
    source
}

fn streaming() -> Expense {
    Expense {
        essential: false,
        ..expense("streaming", 1_599, ExpenseCategory::Subscriptions, Frequency::Monthly, "2026-01-01")
    }
}

fn sample_expenses() -> Vec<Expense> {
    let mut rent = rent();
    rent.amount_cents = 180_000;
    vec![
        rent,
        streaming(),
        expense("car insurance", 90_000, ExpenseCategory::Insurance, Frequency::Annual, "2026-03-10"),
        Expense {
            essential: false,
            ..expense("laptop", 120_000, ExpenseCategory::Other, Frequency::Once, "2026-04-02")
        },
    ]
}

#[test]
fn averages_recurring_expenses_without_one_time_costs() {
    let totals = summarize(&sample_expenses(), Basis::MonthlyAverage);
    assert_eq!(totals.total, 180_000 + 1_599 + 7_500);
    assert_eq!(totals.essential, 187_500);
    assert_eq!(totals.discretionary, 1_599);
}

#[test]
fn places_annual_and_one_time_costs_in_their_month() {
    let expenses = sample_expenses();
    assert_eq!(summarize(&expenses, Basis::InMonth(m("2026-03"))).total, 180_000 + 1_599 + 90_000);
    assert_eq!(summarize(&expenses, Basis::InMonth(m("2026-04"))).total, 180_000 + 1_599 + 120_000);
    assert_eq!(summarize(&expenses, Basis::InMonth(m("2026-05"))).total, 181_599);
}

#[test]
fn ranks_categories_by_amount() {
    let shares = category_shares(&summarize(&sample_expenses(), Basis::MonthlyAverage));
    let order: Vec<_> = shares.iter().map(|share| share.category).collect();
    assert_eq!(order, [ExpenseCategory::Housing, ExpenseCategory::Insurance, ExpenseCategory::Subscriptions]);
}

#[test]
fn computes_free_cash_flow_and_savings_rate() {
    let mut payroll_401k = account(0, 40_000);
    payroll_401k.funded_by = FundedBy::Paycheck;
    payroll_401k.employer_match_bps = 5_000;
    let mut finance = data();
    finance.incomes = vec![salary()];
    finance.expenses = sample_expenses()[..2].to_vec();
    finance.goals = vec![goal(1_000_000, 0, 50_000)];
    finance.investments = vec![account(0, 25_000), payroll_401k];

    let plan = monthly_plan(&finance);
    // Gross 6,000; tax 1,200; 401(k) 400; take-home 4,400.
    assert_eq!(plan.income.net, 440_000);
    assert_eq!(plan.goal_contributions, 50_000);
    assert_eq!(plan.cash_investing, 25_000);
    assert_eq!(plan.employer_match, 20_000);
    assert_eq!(plan.free_cash_flow, 440_000 - 181_599 - 50_000 - 25_000);
    assert_eq!(plan.total_savings, 50_000 + 25_000 + 40_000);
    assert_eq!(plan.savings_rate_bps, Some(1_917));
}

#[test]
fn funded_goals_stop_drawing_contributions() {
    let mut finance = data();
    finance.goals = vec![goal(1_000_000, 1_000_000, 50_000)];
    assert_eq!(monthly_plan(&finance).goal_contributions, 0);
}

#[test]
fn reports_negative_cash_flow() {
    let mut finance = data();
    finance.incomes = vec![income("pay", 100_000, Frequency::Monthly, "2026-01-01")];
    finance.expenses = vec![rent()];
    assert_eq!(monthly_plan(&finance).free_cash_flow, -50_000);
}

#[test]
fn handles_zero_income_and_zero_expenses() {
    let plan = monthly_plan(&data());
    assert_eq!(plan.free_cash_flow, 0);
    assert_eq!(plan.savings_rate_bps, None);
    let rule = fifty_thirty_twenty(&plan);
    assert_eq!(rule.base, 0);
    assert_eq!(rule.needs.actual_bps, None);
}

#[test]
fn fifty_thirty_twenty_buckets_add_up() {
    let mut finance = data();
    finance.incomes = vec![salary()];
    finance.expenses = sample_expenses()[..2].to_vec();
    let rule = fifty_thirty_twenty(&monthly_plan(&finance));
    assert_eq!(rule.base, 480_000);
    assert_eq!(rule.needs.target, 240_000);
    assert_eq!(rule.needs.actual + rule.wants.actual + rule.savings.actual + rule.unassigned, rule.base);
}

#[test]
fn three_paycheck_month_cash_flow() {
    let mut finance = data();
    finance.incomes = vec![income("pay", 200_000, Frequency::Biweekly, "2026-01-02")];
    finance.expenses = vec![rent()];
    assert_eq!(month_cash_flow(&finance, m("2026-01")).net, 600_000 - 150_000);
    assert_eq!(month_cash_flow(&finance, m("2026-02")).net, 400_000 - 150_000);
    assert_eq!(cash_flow_range(&finance, m("2026-01"), 12).len(), 12);
}

#[test]
fn classifies_budget_rows() {
    let limits = [
        BudgetLimit { category: ExpenseCategory::Housing, monthly_limit_cents: 200_000 },
        BudgetLimit { category: ExpenseCategory::Dining, monthly_limit_cents: 30_000 },
        BudgetLimit { category: ExpenseCategory::Subscriptions, monthly_limit_cents: 1_000 },
        BudgetLimit { category: ExpenseCategory::Travel, monthly_limit_cents: 0 },
    ];
    let expenses = vec![
        expense("rent", 180_000, ExpenseCategory::Housing, Frequency::Monthly, "2026-01-01"),
        expense("dining", 28_000, ExpenseCategory::Dining, Frequency::Monthly, "2026-01-01"),
        streaming(),
        expense("misc", 5_000, ExpenseCategory::Other, Frequency::Monthly, "2026-01-01"),
    ];
    let rows = budget_rows(&limits, &summarize(&expenses, Basis::MonthlyAverage));
    let row = |category| *rows.iter().find(|row| row.category == category).unwrap();

    let housing = row(ExpenseCategory::Housing);
    assert_eq!((housing.status, housing.remaining, housing.used_bps), (BudgetStatus::Near, Some(20_000), Some(9_000)));
    assert_eq!(row(ExpenseCategory::Dining).status, BudgetStatus::Near);
    let subscriptions = row(ExpenseCategory::Subscriptions);
    assert_eq!((subscriptions.status, subscriptions.remaining), (BudgetStatus::Over, Some(-599)));
    let other = row(ExpenseCategory::Other);
    assert_eq!((other.status, other.limit), (BudgetStatus::Unbudgeted, None));
    let travel = row(ExpenseCategory::Travel);
    assert_eq!((travel.status, travel.used_bps), (BudgetStatus::Under, Some(0)));
    assert_eq!(rows[0].category, ExpenseCategory::Housing);
}

#[test]
fn budget_report_totals() {
    let mut finance = data();
    finance.expenses = vec![rent()];
    finance.budgets = vec![BudgetLimit { category: ExpenseCategory::Housing, monthly_limit_cents: 160_000 }];
    let report = budget_report(&finance, m("2026-02"));
    assert_eq!((report.total_limit, report.total_planned), (160_000, 150_000));
}

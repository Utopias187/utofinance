mod common;

use common::*;
use utofinance_engine::calendar::{EventKind, calendar_events, upcoming_events};
use utofinance_engine::cashflow::monthly_plan;
use utofinance_engine::insights::{Insight, insights};
use utofinance_engine::model::*;
use utofinance_engine::simulator::simulate;

fn household() -> FinanceData {
    let mut finance = data();
    finance.incomes = vec![income("pay", 500_000, Frequency::Monthly, "2026-01-01")];
    let mut rent = rent();
    rent.amount_cents = 300_000;
    finance.expenses = vec![rent];
    finance.goals = vec![goal(100_000_000, 0, 50_000)];
    finance.settings.starting_balance_cents = 100_000;
    finance
}

#[test]
fn baseline_projection() {
    let result = simulate(&household(), None, m("2026-01"), 6);
    let first = result.points[0];
    assert_eq!(
        (first.income, first.expenses, first.savings, first.net, first.cash),
        (500_000, 300_000, 50_000, 150_000, 250_000)
    );
    assert_eq!(result.summary.ending_cash, 100_000 + 6 * 150_000);
    assert_eq!(result.summary.total_saved, 300_000);
    assert_eq!(result.summary.negative_months, 0);
    assert_eq!(result.summary.average_net, 150_000);
}

#[test]
fn percentage_changes_and_new_costs() {
    let scenario = Scenario {
        income_change_bps: 1_000,
        expense_change_bps: -500,
        extra_monthly_expense_cents: 20_000,
        extra_monthly_savings_cents: 10_000,
        ..empty_scenario()
    };
    let first = simulate(&household(), Some(&scenario), m("2026-01"), 1).points[0];
    assert_eq!(first.income, 550_000);
    assert_eq!(first.expenses, 285_000 + 20_000);
    assert_eq!(first.savings, 60_000);
    assert_eq!(first.net, 550_000 - 305_000 - 60_000);
}

#[test]
fn income_interruption_drives_cash_negative() {
    let scenario =
        Scenario { income_interruption: Some(IncomeInterruption { start_offset: 1, months: 2 }), ..empty_scenario() };
    let result = simulate(&household(), Some(&scenario), m("2026-01"), 6);
    let incomes: Vec<_> = result.points.iter().map(|p| p.income).collect();
    assert_eq!(incomes, [500_000, 0, 0, 500_000, 500_000, 500_000]);
    assert_eq!(result.summary.first_negative_month, Some(m("2026-02")));
    assert_eq!(result.summary.negative_months, 4);
    assert_eq!(result.summary.lowest_cash, 250_000 - 2 * 350_000);
    assert_eq!(result.summary.lowest_cash_month, Some(m("2026-03")));
}

#[test]
fn one_time_events_land_in_their_month() {
    let scenario = Scenario {
        events: vec![
            ScenarioEvent { id: "bonus".into(), label: "Bonus".into(), month_offset: 2, amount_cents: 400_000 },
            ScenarioEvent { id: "roof".into(), label: "Roof".into(), month_offset: 2, amount_cents: -150_000 },
        ],
        ..empty_scenario()
    };
    let points = simulate(&household(), Some(&scenario), m("2026-01"), 4).points;
    assert_eq!(points[2].events, 250_000);
    assert_eq!(points[3].cash - points[1].cash, 2 * 150_000 + 250_000);
}

#[test]
fn horizon_is_clamped() {
    assert_eq!(simulate(&household(), None, m("2026-01"), 0).points.len(), 1);
    assert_eq!(simulate(&household(), None, m("2026-01"), 1_000).points.len(), 120);
}

#[test]
fn empty_plan_simulates_to_zero() {
    let summary = simulate(&data(), None, m("2026-01"), 12).summary;
    assert_eq!((summary.ending_cash, summary.negative_months, summary.average_net), (0, 0, 0));
}

fn calendar_data() -> FinanceData {
    let mut finance = data();
    finance.incomes = vec![income("pay", 200_000, Frequency::Biweekly, "2026-01-02")];
    let mut rent = rent();
    rent.autopay = true;
    finance.expenses =
        vec![rent, expense("phone", 6_000, ExpenseCategory::Utilities, Frequency::Monthly, "2026-01-16")];
    finance
}

#[test]
fn calendar_lists_events_in_order() {
    let events = calendar_events(&calendar_data(), d("2026-01-01"), d("2026-01-31"));
    let listed: Vec<_> = events.iter().map(|e| format!("{} {:?} {}", e.date, e.kind, e.label)).collect();
    assert_eq!(
        listed,
        [
            "2026-01-01 Bill rent",
            "2026-01-02 Payday pay",
            "2026-01-16 Bill phone",
            "2026-01-16 Payday pay",
            "2026-01-30 Payday pay",
        ]
    );
    assert!(events[0].autopay);
    assert_eq!(events[0].kind, EventKind::Bill);
    let upcoming: Vec<_> = upcoming_events(&calendar_data(), d("2026-01-15"), 7).iter().map(|e| e.date).collect();
    assert_eq!(upcoming, [d("2026-01-16"), d("2026-01-16")]);
    assert!(upcoming_events(&calendar_data(), d("2026-01-15"), 0).is_empty());
}

#[test]
fn insights_for_empty_and_stretched_plans() {
    let empty = data();
    assert_eq!(insights(&empty, &monthly_plan(&empty), m("2026-01")), [Insight::Empty]);

    let mut stretched = data();
    stretched.incomes = vec![income("pay", 100_000, Frequency::Monthly, "2026-01-01")];
    stretched.expenses = vec![rent()];
    stretched.budgets = vec![BudgetLimit { category: ExpenseCategory::Housing, monthly_limit_cents: 120_000 }];
    stretched.goals = vec![goal(1_000_000, 10_000, 50_000)];
    let found = insights(&stretched, &monthly_plan(&stretched), m("2026-01"));
    assert_eq!(found[0], Insight::NegativeCashFlow { shortfall: 100_000 });
    assert_eq!(found[1], Insight::OverBudget { categories: vec![ExpenseCategory::Housing] });
    assert_eq!(found[2], Insight::EmergencyFund { cushion: 450_000, saved: Some(10_000) });
    assert_eq!(found.len(), 3);
}

#[test]
fn insights_flag_surplus_and_extra_paychecks() {
    let finance = calendar_data();
    let found = insights(&finance, &monthly_plan(&finance), m("2026-02"));
    assert!(found.iter().any(|insight| matches!(insight, Insight::Unassigned { .. })));
    assert!(found.iter().any(|insight| matches!(
        insight,
        Insight::ExtraPaycheck { month, paychecks: 3, .. } if *month == m("2026-07")
    )));
}

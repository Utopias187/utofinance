mod common;

use common::*;
use utofinance_engine::goals::*;
use utofinance_engine::growth::{balance_after, monthly_rate};
use utofinance_engine::investments::*;
use utofinance_engine::model::Allocation;

#[test]
fn goal_months_without_interest() {
    assert_eq!(months_to_reach(0, 100_000, 10_000, 0), Some(10));
    assert_eq!(months_to_reach(5_000, 100_000, 10_000, 0), Some(10));
    assert_eq!(months_to_reach(100_000, 100_000, 0, 0), Some(0));
    assert_eq!(months_to_reach(1_000, 100_000, 0, 0), None);
}

#[test]
fn interest_shortens_the_timeline() {
    assert_eq!(months_to_reach(0, 1_000_000, 20_000, 0), Some(50));
    assert!(months_to_reach(0, 1_000_000, 20_000, 450).unwrap() < 50);
}

#[test]
fn required_contribution_without_interest() {
    assert_eq!(required_monthly_contribution(0, 100_000, 3, 0), 33_334);
    assert_eq!(required_monthly_contribution(90_000, 100_000, 0, 0), 10_000);
    assert_eq!(required_monthly_contribution(120_000, 100_000, 6, 0), 0);
}

#[test]
fn required_contribution_reaches_target_with_interest() {
    for (saved, target, months, apy) in
        [(250_000, 2_000_000, 36, 425), (0, 500_000, 12, 500), (10_000, 3_000_000, 120, 410)]
    {
        let payment = required_monthly_contribution(saved, target, months, apy);
        let rate = monthly_rate(apy);
        let reached = balance_after(saved, rate, payment, months as u32);
        assert!(reached >= target, "{payment} only reaches {reached}");
        assert!(balance_after(saved, rate, payment - 1, months as u32) < target, "{payment} is not minimal");
    }
}

#[test]
fn goal_status_behind_deadline() {
    let mut g = goal(600_000, 0, 10_000);
    g.target_date = Some(d("2027-06-30"));
    let projection = project(&g, m("2026-12"));
    assert_eq!(projection.months_until_deadline, Some(6));
    assert_eq!(projection.status, GoalStatus::Behind);
    assert_eq!(projection.required_monthly, Some(100_000));
    assert_eq!(projection.projected_month, Some(m("2031-12")));
}

#[test]
fn goal_statuses() {
    let mut on_track = goal(60_000, 0, 10_000);
    on_track.target_date = Some(d("2027-12-01"));
    assert_eq!(project(&on_track, m("2026-12")).status, GoalStatus::OnTrack);

    let complete = project(&goal(10_000, 12_000, 0), m("2026-12"));
    assert_eq!((complete.status, complete.remaining, complete.progress_bps), (GoalStatus::Complete, 0, 10_000));

    assert_eq!(project(&goal(1_000_000, 0, 50_000), m("2026-12")).status, GoalStatus::NoDeadline);
    assert_eq!(project(&goal(1_000_000, 0, 0), m("2026-12")).status, GoalStatus::Stalled);
}

#[test]
fn goal_series_stops_at_target() {
    let series = balance_series(&goal(30_000, 0, 10_000), m("2026-12"), 24);
    let balances: Vec<_> = series.iter().map(|point| point.balance).collect();
    assert_eq!(balances, [0, 10_000, 20_000, 30_000]);
    assert_eq!(series.last().unwrap().month, m("2027-03"));
}

#[test]
fn investments_without_growth() {
    let points = project_account(&account(100_000, 10_000), 2);
    assert_eq!(points[2], InvestmentYear { year: 2, balance: 340_000, contributions: 240_000, growth: 0 });
}

#[test]
fn investments_compound_to_the_annual_return() {
    let mut a = account(1_000_000, 0);
    a.expected_return_bps = 700;
    let year_one = project_account(&a, 1)[1];
    assert!((year_one.balance - 1_070_000).abs() <= 1);
    assert_eq!(year_one.growth, year_one.balance - 1_000_000);
}

#[test]
fn employer_match_is_deposited() {
    let mut a = account(0, 50_000);
    a.employer_match_bps = 5_000;
    assert_eq!(employer_match(&a), 25_000);
    assert_eq!(project_account(&a, 1)[1].contributions, 900_000);
}

#[test]
fn portfolio_projection_sums_accounts() {
    let portfolio = project_portfolio(&[account(100_000, 10_000), account(50_000, 0)], 3);
    assert_eq!(portfolio.len(), 4);
    assert_eq!(portfolio[0].balance, 150_000);
    assert_eq!(portfolio[3].balance, 150_000 + 360_000);
    let empty: Vec<_> = project_portfolio(&[], 2).iter().map(|p| p.balance).collect();
    assert_eq!(empty, [0, 0, 0]);
}

#[test]
fn allocation_is_balance_weighted() {
    let mut equities = account(300_000, 0);
    equities.allocation = Allocation { stocks: 100, bonds: 0, cash: 0 };
    let mut income_fund = account(100_000, 0);
    income_fund.allocation = Allocation { stocks: 0, bonds: 60, cash: 40 };
    let allocation = portfolio_allocation(&[equities, income_fund]).unwrap();
    assert_eq!((allocation.stocks, allocation.bonds, allocation.cash), (75.0, 15.0, 10.0));
    assert!(portfolio_allocation(&[account(0, 0)]).is_none());
    assert!(is_valid_allocation(&Allocation { stocks: 70, bonds: 20, cash: 10 }));
    assert!(!is_valid_allocation(&Allocation { stocks: 70, bonds: 20, cash: 5 }));
}

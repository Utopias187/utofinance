//! Investment account projections and allocation.

use rust_decimal::prelude::*;
use serde::Serialize;

use crate::growth::{grow_one_month, monthly_rate};
use crate::model::{Allocation, InvestmentAccount};
use crate::money::{Cents, ROUNDING, apply_rate};

pub fn employer_match(account: &InvestmentAccount) -> Cents {
    apply_rate(account.monthly_contribution_cents, account.employer_match_bps)
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct InvestmentYear {
    pub year: u32,
    pub balance: Cents,
    /// Cumulative deposits including employer match, excluding the starting balance.
    pub contributions: Cents,
    pub growth: Cents,
}

/// Year-end balances with monthly compounding and end-of-month deposits.
pub fn project_account(account: &InvestmentAccount, years: u32) -> Vec<InvestmentYear> {
    let rate = monthly_rate(account.expected_return_bps);
    let deposit = account.monthly_contribution_cents + employer_match(account);
    let mut balance = account.balance_cents;
    let mut points = vec![InvestmentYear { year: 0, balance, ..Default::default() }];
    for year in 1..=years {
        for _ in 0..12 {
            balance = grow_one_month(balance, rate, deposit);
        }
        let contributions = deposit * 12 * i64::from(year);
        points.push(InvestmentYear {
            year,
            balance,
            contributions,
            growth: balance - account.balance_cents - contributions,
        });
    }
    points
}

pub fn project_portfolio(accounts: &[InvestmentAccount], years: u32) -> Vec<InvestmentYear> {
    let projections: Vec<_> = accounts.iter().map(|account| project_account(account, years)).collect();
    (0..=years)
        .map(|year| {
            let at = |field: fn(&InvestmentYear) -> Cents| -> Cents {
                projections.iter().map(|points| field(&points[year as usize])).sum()
            };
            InvestmentYear {
                year,
                balance: at(|p| p.balance),
                contributions: at(|p| p.contributions),
                growth: at(|p| p.growth),
            }
        })
        .collect()
}

/// Balance-weighted allocation in percent, to one decimal place.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct WeightedAllocation {
    pub stocks: f64,
    pub bonds: f64,
    pub cash: f64,
}

/// `None` when no account holds a balance.
pub fn portfolio_allocation(accounts: &[InvestmentAccount]) -> Option<WeightedAllocation> {
    let total: Cents = accounts.iter().map(|account| account.balance_cents).sum();
    if total <= 0 {
        return None;
    }
    let weighted = |part: fn(&Allocation) -> u32| -> f64 {
        let sum: Decimal = accounts
            .iter()
            .map(|account| Decimal::from(account.balance_cents) * Decimal::from(part(&account.allocation)))
            .sum();
        (sum / Decimal::from(total)).round_dp_with_strategy(1, ROUNDING).to_f64().unwrap_or(0.0)
    };
    Some(WeightedAllocation {
        stocks: weighted(|a| a.stocks),
        bonds: weighted(|a| a.bonds),
        cash: weighted(|a| a.cash),
    })
}

pub fn is_valid_allocation(allocation: &Allocation) -> bool {
    allocation.stocks + allocation.bonds + allocation.cash == 100
}

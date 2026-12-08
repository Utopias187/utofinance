//! The persisted plan. Field names match the TypeScript model (camelCase)
//! so data crosses the WebAssembly boundary without a translation layer.

use serde::{Deserialize, Serialize};

use crate::dates::Date;
use crate::money::{Bps, Cents};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Frequency {
    Weekly,
    Biweekly,
    Semimonthly,
    Monthly,
    Quarterly,
    Annual,
    Once,
}

/// When something recurs: `start_date` is both the first occurrence and the
/// anchor for day- and month-stepped frequencies.
pub trait Scheduled {
    fn frequency(&self) -> Frequency;
    fn start_date(&self) -> Date;
    fn end_date(&self) -> Option<Date>;
}

macro_rules! impl_scheduled {
    ($($type:ty),*) => {$(
        impl Scheduled for $type {
            fn frequency(&self) -> Frequency { self.frequency }
            fn start_date(&self) -> Date { self.start_date }
            fn end_date(&self) -> Option<Date> { self.end_date }
        }
    )*};
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeductionKind {
    Tax,
    Retirement,
    Insurance,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", rename_all_fields = "camelCase")]
pub enum DeductionAmount {
    Fixed { amount_cents: Cents },
    Percent { rate_bps: Bps },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Deduction {
    pub id: String,
    pub name: String,
    pub kind: DeductionKind,
    pub amount: DeductionAmount,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncomeSource {
    pub id: String,
    pub name: String,
    /// Gross pay for one paycheck or payment.
    pub gross_cents: Cents,
    pub frequency: Frequency,
    pub start_date: Date,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_date: Option<Date>,
    #[serde(default)]
    pub deductions: Vec<Deduction>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExpenseCategory {
    Housing,
    Utilities,
    Transportation,
    Groceries,
    Dining,
    Insurance,
    Healthcare,
    Debt,
    Subscriptions,
    Childcare,
    Education,
    Personal,
    Entertainment,
    Travel,
    Gifts,
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Expense {
    pub id: String,
    pub name: String,
    pub amount_cents: Cents,
    pub category: ExpenseCategory,
    pub frequency: Frequency,
    pub start_date: Date,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_date: Option<Date>,
    /// Essential costs are needs in the 50/30/20 split.
    pub essential: bool,
    #[serde(default)]
    pub autopay: bool,
}

impl_scheduled!(IncomeSource, Expense);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetLimit {
    pub category: ExpenseCategory,
    pub monthly_limit_cents: Cents,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GoalKind {
    Emergency,
    Purchase,
    Debt,
    Travel,
    Education,
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    pub id: String,
    pub name: String,
    pub kind: GoalKind,
    pub target_cents: Cents,
    pub saved_cents: Cents,
    pub monthly_contribution_cents: Cents,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_date: Option<Date>,
    /// Annual percentage yield on the saved balance.
    #[serde(default)]
    pub apy_bps: Bps,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountType {
    #[serde(rename = "401k")]
    K401,
    #[serde(rename = "403b")]
    B403,
    #[serde(rename = "ira")]
    Ira,
    #[serde(rename = "roth-ira")]
    RothIra,
    #[serde(rename = "hsa")]
    Hsa,
    #[serde(rename = "brokerage")]
    Brokerage,
    #[serde(rename = "other")]
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FundedBy {
    /// Withheld from pay as a payroll deduction, so not taken from take-home cash again.
    Paycheck,
    Cash,
}

/// Whole-percent split of an account's holdings.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Allocation {
    pub stocks: u32,
    pub bonds: u32,
    pub cash: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvestmentAccount {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub account_type: AccountType,
    pub balance_cents: Cents,
    pub monthly_contribution_cents: Cents,
    pub funded_by: FundedBy,
    /// Employer match as a share of the employee contribution (5000 = 50%).
    #[serde(default)]
    pub employer_match_bps: Bps,
    pub expected_return_bps: Bps,
    pub allocation: Allocation,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioEvent {
    pub id: String,
    pub label: String,
    /// Months after the simulation start; 0 is the first simulated month.
    pub month_offset: u32,
    /// Positive adds cash (a bonus), negative removes it (a repair).
    pub amount_cents: Cents,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncomeInterruption {
    pub start_offset: u32,
    pub months: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scenario {
    pub id: String,
    pub name: String,
    pub horizon_months: u32,
    pub income_change_bps: Bps,
    pub expense_change_bps: Bps,
    pub extra_monthly_expense_cents: Cents,
    pub extra_monthly_savings_cents: Cents,
    #[serde(default)]
    pub income_interruption: Option<IncomeInterruption>,
    #[serde(default)]
    pub events: Vec<ScenarioEvent>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub currency: String,
    /// Cash on hand today; the starting point for projections.
    pub starting_balance_cents: Cents,
    #[serde(default)]
    pub week_starts_on: u8,
}

impl Default for Settings {
    fn default() -> Self {
        Self { currency: "USD".into(), starting_balance_cents: 0, week_starts_on: 0 }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FinanceData {
    pub incomes: Vec<IncomeSource>,
    pub expenses: Vec<Expense>,
    pub budgets: Vec<BudgetLimit>,
    pub goals: Vec<Goal>,
    pub investments: Vec<InvestmentAccount>,
    pub scenarios: Vec<Scenario>,
    pub settings: Settings,
}

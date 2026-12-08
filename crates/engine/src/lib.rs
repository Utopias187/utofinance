//! UtoFinance calculation engine.
//!
//! The single source of truth for every financial calculation in the app:
//! income conversion, payroll deductions, expenses, budgets, savings goals,
//! investment growth and scenario simulation. Money crosses the API as whole
//! cents (`i64`) and is computed with [`rust_decimal::Decimal`]; see
//! [`money`] for the rounding policy.

pub mod calendar;
pub mod cashflow;
pub mod dates;
pub mod expenses;
pub mod goals;
pub mod growth;
pub mod income;
pub mod insights;
pub mod investments;
pub mod model;
pub mod money;
pub mod schedule;
pub mod simulator;

pub use model::FinanceData;

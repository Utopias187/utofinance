//! WebAssembly bindings for the UtoFinance engine.
//!
//! [`Engine`] keeps the deserialized plan in WebAssembly memory, so the
//! plan crosses the JS boundary once per change rather than once per query.
//! Values are converted with `serde-wasm-bindgen` straight to and from JS
//! objects, with no intermediate JSON strings.

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_wasm_bindgen::Serializer;
use utofinance_engine::calendar::{CalendarEvent, calendar_events, upcoming_events};
use utofinance_engine::cashflow::{MonthCashFlow, MonthlyPlan, budget_report, cash_flow_range, monthly_plan};
use utofinance_engine::dates::{Date, MonthKey};
use utofinance_engine::goals::{GoalProjection, balance_series, project};
use utofinance_engine::income::{PayBreakdown, extra_paycheck_months, monthly_average, paycheck};
use utofinance_engine::insights::{Insight, insights};
use utofinance_engine::investments::{
    InvestmentYear, WeightedAllocation, employer_match, portfolio_allocation, project_account, project_portfolio,
};
use utofinance_engine::model::{FinanceData, Frequency, Goal, IncomeSource, Scenario};
use utofinance_engine::money::{self, Cents, MAX_ABS_CENTS};
use utofinance_engine::schedule::{self, next_occurrence};
use utofinance_engine::simulator::simulate;
use wasm_bindgen::prelude::*;

fn js_error(error: impl std::fmt::Display) -> JsError {
    JsError::new(&error.to_string())
}

fn to_js<T: Serialize + ?Sized>(value: &T) -> Result<JsValue, JsError> {
    value.serialize(&Serializer::json_compatible()).map_err(js_error)
}

fn from_js<T: DeserializeOwned>(value: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(value).map_err(js_error)
}

fn month(value: &str) -> Result<MonthKey, JsError> {
    MonthKey::parse(value).map_err(js_error)
}

fn date(value: &str) -> Result<Date, JsError> {
    Date::parse(value).map_err(js_error)
}

fn frequency(value: &str) -> Result<Frequency, JsError> {
    from_js(JsValue::from_str(value))
}

/// JS numbers carry cents; only whole values inside the supported range are accepted.
fn cents(value: f64) -> Result<Cents, JsError> {
    if value.is_finite() && value.fract() == 0.0 && value.abs() <= MAX_ABS_CENTS as f64 {
        Ok(value as Cents)
    } else {
        Err(js_error(format!("{value} is not a whole number of cents")))
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct IncomeSummary {
    id: String,
    paycheck: PayBreakdown,
    monthly: PayBreakdown,
    next_payday: Option<Date>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExpenseSummary {
    id: String,
    monthly: Cents,
    next_due: Option<Date>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AccountSummary {
    id: String,
    employer_match: Cents,
    projected_balance: Cents,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InvestmentOverview {
    portfolio: Vec<InvestmentYear>,
    accounts: Vec<AccountSummary>,
    allocation: Option<WeightedAllocation>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Dashboard {
    plan: MonthlyPlan,
    insights: Vec<Insight>,
    upcoming: Vec<CalendarEvent>,
    cash_flow: Vec<MonthCashFlow>,
    goals: Vec<GoalProjection>,
    portfolio: Vec<InvestmentYear>,
}

#[derive(Serialize)]
struct IncomePreview {
    paycheck: PayBreakdown,
    monthly: PayBreakdown,
}

/// Years shown in the dashboard's portfolio projection.
const DASHBOARD_PORTFOLIO_YEARS: u32 = 10;
const UPCOMING_DAYS: u32 = 14;

#[wasm_bindgen]
pub struct Engine {
    data: FinanceData,
}

#[wasm_bindgen]
impl Engine {
    #[wasm_bindgen(constructor)]
    pub fn new(data: JsValue) -> Result<Engine, JsError> {
        Ok(Self { data: from_js(data)? })
    }

    #[wasm_bindgen(js_name = setData)]
    pub fn set_data(&mut self, data: JsValue) -> Result<(), JsError> {
        self.data = from_js(data)?;
        Ok(())
    }

    /// Everything the dashboard needs in one boundary crossing.
    pub fn dashboard(&self, today: &str, months: u32) -> Result<JsValue, JsError> {
        let today = date(today)?;
        let current = today.month_key();
        let plan = monthly_plan(&self.data);
        to_js(&Dashboard {
            insights: insights(&self.data, &plan, current),
            upcoming: upcoming_events(&self.data, today, UPCOMING_DAYS),
            cash_flow: cash_flow_range(&self.data, current, months.min(120)),
            goals: self.data.goals.iter().map(|goal| project(goal, current)).collect(),
            portfolio: project_portfolio(&self.data.investments, DASHBOARD_PORTFOLIO_YEARS),
            plan,
        })
    }

    #[wasm_bindgen(js_name = monthlyPlan)]
    pub fn monthly_plan(&self) -> Result<JsValue, JsError> {
        to_js(&monthly_plan(&self.data))
    }

    #[wasm_bindgen(js_name = incomeSummaries)]
    pub fn income_summaries(&self, today: &str) -> Result<JsValue, JsError> {
        let today = date(today)?;
        let summaries: Vec<_> = self
            .data
            .incomes
            .iter()
            .map(|income| IncomeSummary {
                id: income.id.clone(),
                paycheck: paycheck(income),
                monthly: monthly_average(income),
                next_payday: next_occurrence(income, today),
            })
            .collect();
        to_js(&summaries)
    }

    #[wasm_bindgen(js_name = expenseSummaries)]
    pub fn expense_summaries(&self, today: &str) -> Result<JsValue, JsError> {
        let today = date(today)?;
        let summaries: Vec<_> = self
            .data
            .expenses
            .iter()
            .map(|expense| ExpenseSummary {
                id: expense.id.clone(),
                monthly: schedule::monthly_equivalent(expense.amount_cents, expense.frequency),
                next_due: next_occurrence(expense, today),
            })
            .collect();
        to_js(&summaries)
    }

    #[wasm_bindgen(js_name = extraPaychecks)]
    pub fn extra_paychecks(&self, from: &str, months: u32) -> Result<JsValue, JsError> {
        let from = month(from)?;
        let months = months.min(120);
        let extras: Vec<_> =
            self.data.incomes.iter().flat_map(|income| extra_paycheck_months(income, from, months)).collect();
        to_js(&extras)
    }

    #[wasm_bindgen(js_name = cashFlowRange)]
    pub fn cash_flow_range(&self, start: &str, months: u32) -> Result<JsValue, JsError> {
        to_js(&cash_flow_range(&self.data, month(start)?, months.min(120)))
    }

    #[wasm_bindgen(js_name = budgetReport)]
    pub fn budget_report(&self, for_month: &str) -> Result<JsValue, JsError> {
        to_js(&budget_report(&self.data, month(for_month)?))
    }

    #[wasm_bindgen(js_name = goalProjections)]
    pub fn goal_projections(&self, current_month: &str) -> Result<JsValue, JsError> {
        let current = month(current_month)?;
        let projections: Vec<_> = self.data.goals.iter().map(|goal| project(goal, current)).collect();
        to_js(&projections)
    }

    #[wasm_bindgen(js_name = goalSeries)]
    pub fn goal_series(&self, goal_id: &str, current_month: &str, months: u32) -> Result<JsValue, JsError> {
        let goal = self
            .data
            .goals
            .iter()
            .find(|goal| goal.id == goal_id)
            .ok_or_else(|| js_error(format!("unknown goal {goal_id}")))?;
        to_js(&balance_series(goal, month(current_month)?, months.min(600)))
    }

    #[wasm_bindgen(js_name = investmentOverview)]
    pub fn investment_overview(&self, years: u32) -> Result<JsValue, JsError> {
        let years = years.min(60);
        let accounts = &self.data.investments;
        to_js(&InvestmentOverview {
            portfolio: project_portfolio(accounts, years),
            accounts: accounts
                .iter()
                .map(|account| AccountSummary {
                    id: account.id.clone(),
                    employer_match: employer_match(account),
                    projected_balance: project_account(account, years).last().map_or(0, |p| p.balance),
                })
                .collect(),
            allocation: portfolio_allocation(accounts),
        })
    }

    /// `scenario` may be `null` for the baseline plan.
    pub fn simulate(&self, scenario: JsValue, start: &str, horizon: u32) -> Result<JsValue, JsError> {
        let scenario: Option<Scenario> = from_js(scenario)?;
        to_js(&simulate(&self.data, scenario.as_ref(), month(start)?, horizon))
    }

    #[wasm_bindgen(js_name = calendarEvents)]
    pub fn calendar_events(&self, from: &str, to: &str) -> Result<JsValue, JsError> {
        to_js(&calendar_events(&self.data, date(from)?, date(to)?))
    }

    #[wasm_bindgen(js_name = upcomingEvents)]
    pub fn upcoming_events(&self, today: &str, days: u32) -> Result<JsValue, JsError> {
        to_js(&upcoming_events(&self.data, date(today)?, days.min(366)))
    }
}

/// Parses user-entered money into cents; `undefined` when it is not an amount.
#[wasm_bindgen(js_name = parseMoney)]
pub fn parse_money(input: &str) -> Option<f64> {
    money::parse_money(input).filter(|cents| cents.abs() <= MAX_ABS_CENTS).map(|cents| cents as f64)
}

#[wasm_bindgen(js_name = monthlyEquivalent)]
pub fn monthly_equivalent(amount_cents: f64, frequency_name: &str) -> Result<f64, JsError> {
    Ok(schedule::monthly_equivalent(cents(amount_cents)?, frequency(frequency_name)?) as f64)
}

/// Converts a per-period amount between recurring frequencies; `undefined` for one-time.
#[wasm_bindgen(js_name = convertAmount)]
pub fn convert_amount(amount_cents: f64, from: &str, to: &str) -> Result<Option<f64>, JsError> {
    let converted = schedule::convert_amount(cents(amount_cents)?, frequency(from)?, frequency(to)?);
    Ok(converted.map(|value| value as f64))
}

/// Paycheck and monthly breakdown for an income that is still being edited.
#[wasm_bindgen(js_name = previewIncome)]
pub fn preview_income(income: JsValue) -> Result<JsValue, JsError> {
    let income: IncomeSource = from_js(income)?;
    to_js(&IncomePreview { paycheck: paycheck(&income), monthly: monthly_average(&income) })
}

/// Projection for a goal that is still being edited.
#[wasm_bindgen(js_name = previewGoal)]
pub fn preview_goal(goal: JsValue, current_month: &str) -> Result<JsValue, JsError> {
    let goal: Goal = from_js(goal)?;
    to_js(&project(&goal, month(current_month)?))
}

//! The JSON shape here is the contract with the TypeScript model in
//! `apps/web/src/lib/finance/types.ts`.

use utofinance_engine::model::*;

const PLAN: &str = r#"{
  "incomes": [{
    "id": "i1", "name": "Salary", "grossCents": 315000, "frequency": "biweekly",
    "startDate": "2026-01-02",
    "deductions": [
      { "id": "d1", "name": "Tax", "kind": "tax", "amount": { "type": "percent", "rateBps": 1200 } },
      { "id": "d2", "name": "Medical", "kind": "insurance", "amount": { "type": "fixed", "amountCents": 8640 } }
    ]
  }],
  "expenses": [{
    "id": "e1", "name": "Rent", "amountCents": 165000, "category": "housing", "frequency": "monthly",
    "startDate": "2026-01-01", "endDate": "2027-01-01", "essential": true, "autopay": true
  }],
  "budgets": [{ "category": "housing", "monthlyLimitCents": 170000 }],
  "goals": [{
    "id": "g1", "name": "Trip", "kind": "travel", "targetCents": 500000, "savedCents": 1000,
    "monthlyContributionCents": 25000, "targetDate": "2027-06-01", "apyBps": 400
  }],
  "investments": [{
    "id": "a1", "name": "401(k)", "type": "401k", "balanceCents": 2450000, "monthlyContributionCents": 40950,
    "fundedBy": "paycheck", "employerMatchBps": 5000, "expectedReturnBps": 700,
    "allocation": { "stocks": 90, "bonds": 10, "cash": 0 }
  }],
  "scenarios": [{
    "id": "s1", "name": "Layoff", "horizonMonths": 18, "incomeChangeBps": 0, "expenseChangeBps": -1000,
    "extraMonthlyExpenseCents": 0, "extraMonthlySavingsCents": 0,
    "incomeInterruption": { "startOffset": 2, "months": 3 },
    "events": [{ "id": "ev1", "label": "Severance", "monthOffset": 2, "amountCents": 400000 }]
  }],
  "settings": { "currency": "USD", "startingBalanceCents": 485000, "weekStartsOn": 0 }
}"#;

#[test]
fn reads_the_typescript_model() {
    let data: FinanceData = serde_json::from_str(PLAN).unwrap();
    assert_eq!(data.incomes[0].deductions[0].amount, DeductionAmount::Percent { rate_bps: 1_200 });
    assert_eq!(data.expenses[0].end_date.unwrap().to_string(), "2027-01-01");
    assert_eq!(data.investments[0].account_type, AccountType::K401);
    assert_eq!(data.scenarios[0].income_interruption.unwrap().months, 3);
}

#[test]
fn round_trips_without_loss() {
    let data: FinanceData = serde_json::from_str(PLAN).unwrap();
    let again: FinanceData = serde_json::from_str(&serde_json::to_string(&data).unwrap()).unwrap();
    assert_eq!(data, again);
}

#[test]
fn rejects_invalid_values() {
    let bad_date = PLAN.replace("2026-01-02", "2026-02-30");
    assert!(serde_json::from_str::<FinanceData>(&bad_date).is_err());
    let fractional_cents = PLAN.replace("165000", "1650.5");
    assert!(serde_json::from_str::<FinanceData>(&fractional_cents).is_err());
    let unknown_frequency = PLAN.replace("\"monthly\"", "\"fortnightly\"");
    assert!(serde_json::from_str::<FinanceData>(&unknown_frequency).is_err());
}

#[test]
fn missing_collections_default_to_empty() {
    let data: FinanceData = serde_json::from_str("{}").unwrap();
    assert_eq!(data, FinanceData::default());
}

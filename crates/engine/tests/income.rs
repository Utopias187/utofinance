mod common;

use common::*;
use utofinance_engine::income::*;
use utofinance_engine::model::{DeductionKind, Frequency, IncomeSource};

fn with_deductions() -> IncomeSource {
    let mut source = income("salary", 250_000, Frequency::Biweekly, "2026-01-02");
    source.deductions = vec![
        deduction("fed", DeductionKind::Tax, percent(1_200)),
        deduction("fica", DeductionKind::Tax, percent(765)),
        deduction("401k", DeductionKind::Retirement, percent(600)),
        deduction("medical", DeductionKind::Insurance, fixed(8_450)),
    ];
    source
}

#[test]
fn applies_fixed_and_percentage_deductions() {
    let pay = paycheck(&with_deductions());
    assert_eq!(
        pay.deductions,
        DeductionTotals { tax: 30_000 + 19_125, retirement: 15_000, insurance: 8_450, other: 0 }
    );
    assert_eq!(pay.total_deductions, 72_575);
    assert_eq!(pay.net, 177_425);
}

#[test]
fn monthly_components_add_up_to_net() {
    let monthly = monthly_average(&with_deductions());
    assert_eq!(monthly.gross, 541_667); // 2,500 x 26 / 12
    assert_eq!(monthly.deductions.insurance, 18_308); // 84.50 x 26 / 12
    assert_eq!(monthly.gross - monthly.total_deductions, monthly.net);
}

#[test]
fn deductions_can_exceed_gross() {
    let mut source = income("small", 10_000, Frequency::Monthly, "2026-01-01");
    source.deductions = vec![deduction("garnish", DeductionKind::Other, fixed(12_000))];
    assert_eq!(paycheck(&source).net, -2_000);
}

#[test]
fn sums_multiple_sources_and_skips_one_time_pay() {
    let total = total_monthly_average(&[
        income("weekly", 100_000, Frequency::Weekly, "2026-01-02"),
        income("semi", 60_000, Frequency::Semimonthly, "2026-01-01"),
        income("bonus", 1_200_000, Frequency::Annual, "2026-03-01"),
        income("gift", 50_000, Frequency::Once, "2026-01-20"),
    ]);
    assert_eq!(total.gross, 433_333 + 120_000 + 100_000);
}

#[test]
fn zero_income_is_all_zeros() {
    assert_eq!(total_monthly_average(&[]), PayBreakdown::default());
    assert_eq!(income_for_month(&[], m("2026-01")), MonthIncome::default());
}

#[test]
fn counts_real_paychecks_in_a_month() {
    let month = income_for_month(
        &[
            income("salary", 200_000, Frequency::Biweekly, "2026-01-02"),
            income("gift", 50_000, Frequency::Once, "2026-01-20"),
        ],
        m("2026-01"),
    );
    assert_eq!(month.paychecks, 4);
    assert_eq!(month.pay.gross, 650_000);
}

#[test]
fn finds_three_paycheck_biweekly_months() {
    let source = income("salary", 200_000, Frequency::Biweekly, "2026-01-02");
    let extras = extra_paycheck_months(&source, m("2026-01"), 12);
    let months: Vec<_> = extras.iter().map(|e| e.month.to_string()).collect();
    assert_eq!(months, ["2026-01", "2026-07"]);
    assert_eq!((extras[0].paychecks, extras[0].extra_net), (3, 200_000));
}

#[test]
fn finds_five_paycheck_weekly_months() {
    let source = income("weekly", 100_000, Frequency::Weekly, "2026-01-02");
    let months: Vec<_> = extra_paycheck_months(&source, m("2026-01"), 12).iter().map(|e| e.month.to_string()).collect();
    assert_eq!(months, ["2026-01", "2026-05", "2026-07", "2026-10"]);
}

#[test]
fn fixed_schedules_have_no_extra_paychecks() {
    for frequency in [Frequency::Semimonthly, Frequency::Monthly] {
        assert!(extra_paycheck_months(&income("pay", 1, frequency, "2026-01-01"), m("2026-01"), 12).is_empty());
    }
}

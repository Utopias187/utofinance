//! Paydays and bills on a calendar.

use serde::Serialize;

use crate::dates::Date;
use crate::income::paycheck;
use crate::model::FinanceData;
use crate::money::Cents;
use crate::schedule::occurrences_between;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EventKind {
    Bill,
    Payday,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    pub date: Date,
    pub kind: EventKind,
    pub source_id: String,
    pub label: String,
    /// Net pay for paydays, the amount due for bills.
    pub amount_cents: Cents,
    pub autopay: bool,
}

pub fn calendar_events(data: &FinanceData, from: Date, to: Date) -> Vec<CalendarEvent> {
    let paydays = data.incomes.iter().flat_map(|income| {
        let net = paycheck(income).net;
        occurrences_between(income, from, to).into_iter().map(move |date| CalendarEvent {
            date,
            kind: EventKind::Payday,
            source_id: income.id.clone(),
            label: income.name.clone(),
            amount_cents: net,
            autopay: false,
        })
    });
    let bills = data.expenses.iter().flat_map(|expense| {
        occurrences_between(expense, from, to).into_iter().map(move |date| CalendarEvent {
            date,
            kind: EventKind::Bill,
            source_id: expense.id.clone(),
            label: expense.name.clone(),
            amount_cents: expense.amount_cents,
            autopay: expense.autopay,
        })
    });
    let mut events: Vec<_> = paydays.chain(bills).collect();
    events.sort_by(|a, b| a.date.cmp(&b.date).then(a.kind.cmp(&b.kind)).then(b.amount_cents.cmp(&a.amount_cents)));
    events
}

/// Events in the `days` days starting with `today`.
pub fn upcoming_events(data: &FinanceData, today: Date, days: u32) -> Vec<CalendarEvent> {
    if days == 0 {
        return Vec::new();
    }
    calendar_events(data, today, today.add_days(i64::from(days) - 1))
}

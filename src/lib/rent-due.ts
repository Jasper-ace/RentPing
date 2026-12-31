export type RentalDueAgreement = {
  id: string;
  organization_id: string;
  starts_on: string;
  ends_on: string | null;
  due_day: number;
  status: string;
};

export type RentalDueInvoice = {
  tenancy_id: string;
  organization_id: string;
  period_start: string;
  due_on: string;
  status: string;
  total_centavos: number | string;
  paid_centavos: number | string;
};

export type RentDue = { date: string; source: 'invoice' | 'scheduled'; daysAway: number };

/** Date-only arithmetic avoids moving the landlord's due day across time zones. */
function monthlyDate(anchor: string, offset: number, day: number) {
  const [year, month] = anchor.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, day)).toISOString().slice(0, 10);
}

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
}

export function formatRentDueDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
}

export function rentDueStatus(due: RentDue) {
  if (due.daysAway < 0) return `Overdue by ${-due.daysAway} day${due.daysAway === -1 ? '' : 's'}`;
  if (due.daysAway === 0) return 'Due today';
  if (due.daysAway === 1) return 'Due tomorrow';
  return `Due in ${due.daysAway} days`;
}

export function getRentalDue(agreement: RentalDueAgreement, invoices: readonly RentalDueInvoice[], today: string): RentDue | null {
  const relevant = invoices.filter(i => i.tenancy_id === agreement.id && i.organization_id === agreement.organization_id && i.status !== 'draft');
  // Issued outstanding invoices override an estimate from the lease, including
  // overdue invoices or invoices from a rental that has already ended.
  const outstanding = relevant.filter(i => !['paid', 'cancelled'].includes(i.status) && Number(i.total_centavos) > Number(i.paid_centavos));
  const first = outstanding.sort((a, b) => a.due_on.localeCompare(b.due_on))[0];
  if (first) return { date: first.due_on, source: 'invoice', daysAway: daysUntil(first.due_on, today) };

  if (agreement.status !== 'active' || (agreement.ends_on && agreement.ends_on < today) || !Number.isInteger(agreement.due_day) || agreement.due_day < 1 || agreement.due_day > 28) return null;
  const anchor = agreement.starts_on > today ? agreement.starts_on : today;
  const closedMonths = new Set(relevant.filter(i => i.status === 'paid' || i.status === 'cancelled' || Number(i.total_centavos) <= Number(i.paid_centavos)).map(i => i.period_start.slice(0, 7)));
  let offset = monthlyDate(anchor, 0, agreement.due_day) < anchor ? 1 : 0;
  // Skip months already settled or cancelled without inferring an unpaid bill.
  for (let i = 0; i <= closedMonths.size; i++, offset++) {
    const date = monthlyDate(anchor, offset, agreement.due_day);
    if (agreement.ends_on && date > agreement.ends_on) return null;
    if (!closedMonths.has(date.slice(0, 7))) return { date, source: 'scheduled', daysAway: daysUntil(date, today) };
  }
  return null;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRentDueDate, getRentalDue, rentDueStatus, type RentalDueAgreement, type RentalDueInvoice } from '../src/lib/rent-due.ts';

const lease: RentalDueAgreement = { id:'rental-1',organization_id:'org-1',starts_on:'2026-12-30',ends_on:null,due_day:1,status:'active' };
const bill: RentalDueInvoice = { tenancy_id:lease.id,organization_id:lease.organization_id,period_start:'2027-01-01',due_on:'2027-01-03',status:'unpaid',total_centavos:1000000,paid_centavos:0 };

test('next scheduled due date rolls into the next year, as in the tenant dashboard',()=>{
  const due=getRentalDue(lease,[],'2026-12-30');
  assert.deepEqual(due,{date:'2027-01-01',source:'scheduled',daysAway:2});
  assert.equal(formatRentDueDate(due!.date),'Jan 1, 2027');
  assert.equal(rentDueStatus(due!),'Due in 2 days');
});
test('the due day is inclusive and respects Manila date passed by the caller',()=>{
  assert.equal(rentDueStatus(getRentalDue(lease,[],'2027-01-01')!),'Due today');
  assert.equal(rentDueStatus(getRentalDue(lease,[],'2026-12-31')!),'Due tomorrow');
});
test('issued invoice dates override the agreement estimate and identify overdue days',()=>{
  const due=getRentalDue(lease,[bill],'2027-01-04');
  assert.deepEqual(due,{date:'2027-01-03',source:'invoice',daysAway:-1});
  assert.equal(rentDueStatus(due!),'Overdue by 1 day');
});
test('the oldest outstanding issued invoice is preferred, including partial payments',()=>{
  const overdue={...bill,period_start:'2026-12-01',due_on:'2026-12-30',status:'partially_paid',paid_centavos:250000};
  assert.equal(getRentalDue(lease,[bill,overdue],'2027-01-01')?.date,'2026-12-30');
});
test('paid and cancelled months do not appear as upcoming charges, even if prepaid',()=>{
  const paid={...bill,status:'paid',paid_centavos:bill.total_centavos};
  const cancelled={...bill,period_start:'2027-02-01',due_on:'2027-02-01',status:'cancelled'};
  assert.equal(getRentalDue(lease,[paid,cancelled],'2026-12-30')?.date,'2027-03-01');
});
test('unrelated, cross-workspace and draft invoices do not affect the due date',()=>{
  assert.equal(getRentalDue(lease,[{...bill,organization_id:'other'},{...bill,tenancy_id:'other'},{...bill,status:'draft'}],'2026-12-30')?.date,'2027-01-01');
});
test('scheduled dates are within the lease period, and inactive rentals have no future estimate',()=>{
  assert.equal(getRentalDue({...lease,starts_on:'2027-02-02'},[],'2026-12-30')?.date,'2027-03-01');
  assert.equal(getRentalDue({...lease,ends_on:'2026-12-31'},[],'2026-12-30'),null);
  assert.equal(getRentalDue({...lease,status:'ended'},[],'2027-01-03'),null);
  assert.equal(getRentalDue({...lease,status:'ended'},[bill],'2027-01-05')?.date,'2027-01-03');
});

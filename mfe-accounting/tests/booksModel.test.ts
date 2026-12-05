import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  drCr, emptyVoucher, financialYearStart, gstPreview, lineTotals, voucherProblem, voucherRequest,
} from '../src/pages/booksModel.ts';

describe('journal lines', () => {
  it('totals debits and credits and spots a balanced entry', () => {
    const t = lineTotals([
      { accountCode: '1120', debitAmount: '100.10', creditAmount: '' },
      { accountCode: '4100', debitAmount: '', creditAmount: '100.1' },
    ]);
    assert.deepEqual(t, { debit: 100.1, credit: 100.1, balanced: true });
  });
  it('treats an all-zero entry as not balanced', () => {
    assert.equal(lineTotals([{ accountCode: 'x', debitAmount: '', creditAmount: '' }]).balanced, false);
  });
});

describe('GST preview', () => {
  it('splits intra-state tax into CGST and SGST', () => {
    assert.deepEqual(gstPreview(1000, 18, 'INTRA'), { cgst: 90, sgst: 90, igst: 0, tax: 180, total: 1180 });
  });
  it('puts inter-state tax into IGST', () => {
    assert.deepEqual(gstPreview(1000, 5, 'INTER'), { cgst: 0, sgst: 0, igst: 50, tax: 50, total: 1050 });
  });
  it('keeps the two halves adding up to the tax on odd paise', () => {
    const g = gstPreview(10.01, 5, 'INTRA');
    assert.equal(Math.round((g.cgst + g.sgst) * 100), Math.round(g.tax * 100));
  });
});

describe('voucher form', () => {
  const base = { ...emptyVoucher('2026-12-05') };
  it('asks for a type, then an amount', () => {
    assert.equal(voucherProblem(base), 'Choose a voucher type.');
    assert.equal(voucherProblem({ ...base, type: 'RECEIPT' }), 'Enter an amount above zero.');
    assert.equal(voucherProblem({ ...base, type: 'RECEIPT', amount: '-5' }), 'Enter an amount above zero.');
    assert.equal(voucherProblem({ ...base, type: 'RECEIPT', amount: '250' }), '');
  });
  it('needs two different accounts for a contra', () => {
    const c = { ...base, type: 'CONTRA' as const, amount: '10' };
    assert.match(voucherProblem(c), /both/);
    assert.match(voucherProblem({ ...c, accountCode: '1110', counterAccountCode: '1110' }), /different/);
    assert.equal(voucherProblem({ ...c, accountCode: '1110', counterAccountCode: '1120' }), '');
  });
  it('checks the GST rate on sales and purchases', () => {
    assert.match(voucherProblem({ ...base, type: 'SALES', amount: '10', gstRate: '120' }), /between 0 and 100/);
  });
  it('needs a balanced journal with one side per line', () => {
    const j = { ...base, type: 'JOURNAL' as const };
    assert.match(voucherProblem(j), /two lines/);
    const both = { ...j, lines: [{ accountCode: '1', debitAmount: '5', creditAmount: '5' }, { accountCode: '2', debitAmount: '', creditAmount: '5' }] };
    assert.match(voucherProblem(both), /either a debit or a credit/);
    const off = { ...j, lines: [{ accountCode: '1', debitAmount: '5', creditAmount: '' }, { accountCode: '2', debitAmount: '', creditAmount: '4' }] };
    assert.match(voucherProblem(off), /must be equal/);
    const ok = { ...j, lines: [{ accountCode: '1', debitAmount: '5', creditAmount: '' }, { accountCode: '2', debitAmount: '', creditAmount: '5' }] };
    assert.equal(voucherProblem(ok), '');
  });
});

describe('voucher request', () => {
  it('sends only filled fields, with GST for sales', () => {
    const form = { ...emptyVoucher('2026-12-05'), type: 'SALES' as const, amount: '1000', gstRate: '18', narration: ' Bulk order ', party: 'Acme' };
    assert.deepEqual(voucherRequest(form, 'k1', 'INR'), {
      type: 'SALES', date: '2026-12-05', currency: 'INR', idempotencyKey: 'k1', narration: 'Bulk order', party: 'Acme',
      amount: 1000, gstRate: 18, supplyType: 'INTRA',
    });
  });
  it('sends journal lines as numbers and drops empty rows', () => {
    const form = { ...emptyVoucher('2026-12-05'), type: 'JOURNAL' as const, lines: [
      { accountCode: '5200', debitAmount: '40', creditAmount: '' },
      { accountCode: '1110', debitAmount: '', creditAmount: '40' },
      { accountCode: '', debitAmount: '', creditAmount: '' },
    ] };
    const body = voucherRequest(form, 'k2', 'INR');
    assert.deepEqual(body.lines, [
      { accountCode: '5200', debitAmount: 40, creditAmount: 0, description: undefined },
      { accountCode: '1110', debitAmount: 0, creditAmount: 40, description: undefined },
    ]);
    assert.equal(body.amount, undefined);
  });
});

describe('report helpers', () => {
  it('shows a closing balance with its side', () => {
    assert.deepEqual(drCr(150, 0), { amount: 150, side: 'Dr' });
    assert.deepEqual(drCr(0, '20.5'), { amount: 20.5, side: 'Cr' });
    assert.deepEqual(drCr(0, 0), { amount: 0, side: '' });
  });
  it('starts the financial year on 1 April', () => {
    assert.equal(financialYearStart(new Date(2026, 11, 5)), '2026-04-01');
    assert.equal(financialYearStart(new Date(2027, 1, 10)), '2026-04-01');
    assert.equal(financialYearStart(new Date(2026, 3, 1)), '2026-04-01');
  });
});

// Rules for the books screens (trial balance, vouchers, day book, ageing, GST summary, P&L, balance sheet).
// No runtime imports, so it is unit-tested directly (node --test). The server checks everything again.

export type VoucherType = 'PAYMENT' | 'RECEIPT' | 'CONTRA' | 'JOURNAL' | 'SALES' | 'PURCHASE';

/** What each voucher type records, and what the two account fields mean for it. Blank accounts use the server defaults. */
export const VOUCHER_TYPES: readonly { value: VoucherType; label: string; hint: string; account: string; counter: string }[] = [
  { value: 'RECEIPT', label: 'Receipt', hint: 'Money received, for example a customer paying an invoice.', account: 'Received from (default Receivables 1130)', counter: 'Into (default Bank 1120)' },
  { value: 'PAYMENT', label: 'Payment', hint: 'Money paid out, for example to a supplier.', account: 'Paid to (default Payables 2110)', counter: 'From (default Bank 1120)' },
  { value: 'SALES', label: 'Sales', hint: 'A sale on credit or for cash, with GST on top of the amount.', account: 'Debit (default Receivables 1130)', counter: 'Income (default Sales 4100)' },
  { value: 'PURCHASE', label: 'Purchase', hint: 'A bill from a supplier, with GST on top of the amount.', account: 'Expense (default 5200)', counter: 'Owed to (default Payables 2110)' },
  { value: 'CONTRA', label: 'Contra', hint: 'Moving money between your own cash and bank accounts.', account: 'To account', counter: 'From account' },
  { value: 'JOURNAL', label: 'Journal', hint: 'Any other balanced entry, written line by line.', account: '', counter: '' },
];

export const voucherLabel = (type: string) => VOUCHER_TYPES.find((t) => t.value === type)?.label ?? type;
export const hasGst = (type: string) => type === 'SALES' || type === 'PURCHASE';

export interface JournalLine { accountCode: string; debitAmount: string; creditAmount: string; description?: string }
export interface VoucherForm {
  type: VoucherType | '';
  date: string;
  amount: string;
  narration: string;
  party: string;
  partyType: '' | 'CUSTOMER' | 'SUPPLIER';
  referenceId: string;
  accountCode: string;
  counterAccountCode: string;
  gstRate: string;
  supplyType: 'INTRA' | 'INTER';
  lines: JournalLine[];
}

export const emptyVoucher = (date: string): VoucherForm => ({
  type: '', date, amount: '', narration: '', party: '', partyType: '', referenceId: '', accountCode: '', counterAccountCode: '',
  gstRate: '', supplyType: 'INTRA', lines: [{ accountCode: '', debitAmount: '', creditAmount: '' }, { accountCode: '', debitAmount: '', creditAmount: '' }],
});

const num = (text: string) => (text.trim() === '' ? 0 : Number(text));
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Debit and credit totals of journal lines, and whether they balance (to the paisa). */
export function lineTotals(lines: JournalLine[]): { debit: number; credit: number; balanced: boolean } {
  const debit = round2(lines.reduce((s, l) => s + (Number.isFinite(num(l.debitAmount)) ? num(l.debitAmount) : 0), 0));
  const credit = round2(lines.reduce((s, l) => s + (Number.isFinite(num(l.creditAmount)) ? num(l.creditAmount) : 0), 0));
  return { debit, credit, balanced: debit > 0 && debit === credit };
}

/** GST added on top of a taxable amount: CGST + SGST within the state, IGST between states. */
export function gstPreview(amount: number, rate: number, supplyType: 'INTRA' | 'INTER') {
  const tax = round2((amount * rate) / 100);
  if (supplyType === 'INTER') return { cgst: 0, sgst: 0, igst: tax, tax, total: round2(amount + tax) };
  const cgst = round2(tax / 2);
  return { cgst, sgst: round2(tax - cgst), igst: 0, tax, total: round2(amount + tax) };
}

/** Empty when the form can be sent, else the first thing to fix. */
export function voucherProblem(form: VoucherForm): string {
  if (!form.type) return 'Choose a voucher type.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return 'Enter the voucher date.';
  if (form.type === 'JOURNAL') {
    const used = form.lines.filter((l) => l.accountCode.trim() || l.debitAmount.trim() || l.creditAmount.trim());
    if (used.length < 2) return 'A journal needs at least two lines.';
    for (const l of used) {
      if (!l.accountCode.trim()) return 'Every journal line needs an account code.';
      const d = num(l.debitAmount), c = num(l.creditAmount);
      if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) return 'Line amounts must be positive numbers.';
      if ((d > 0) === (c > 0)) return 'Each line is either a debit or a credit, not both or neither.';
    }
    const t = lineTotals(used);
    if (!t.balanced) return `Debits (${t.debit.toFixed(2)}) and credits (${t.credit.toFixed(2)}) must be equal.`;
    return '';
  }
  const amount = num(form.amount);
  if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) return 'Enter an amount above zero.';
  if (form.type === 'CONTRA') {
    if (!form.accountCode.trim() || !form.counterAccountCode.trim()) return 'A contra needs both the "to" and the "from" account.';
    if (form.accountCode.trim() === form.counterAccountCode.trim()) return 'The two contra accounts must be different.';
  }
  if (hasGst(form.type) && form.gstRate.trim()) {
    const rate = num(form.gstRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return 'The GST rate must be between 0 and 100.';
  }
  return '';
}

/** The POST /finance/vouchers body for a valid form. Blank optional fields are left out so the server uses its defaults. */
export function voucherRequest(form: VoucherForm, idempotencyKey: string, currency: string): Record<string, unknown> {
  const body: Record<string, unknown> = { type: form.type, date: form.date, currency, idempotencyKey };
  const put = (key: string, value: string) => { if (value.trim()) body[key] = value.trim(); };
  put('narration', form.narration);
  put('party', form.party);
  put('partyType', form.partyType);
  put('referenceId', form.referenceId);
  if (form.type === 'JOURNAL') {
    body.lines = form.lines
      .filter((l) => l.accountCode.trim())
      .map((l) => ({ accountCode: l.accountCode.trim(), debitAmount: num(l.debitAmount), creditAmount: num(l.creditAmount), description: l.description?.trim() || undefined }));
    return body;
  }
  body.amount = num(form.amount);
  put('accountCode', form.accountCode);
  put('counterAccountCode', form.counterAccountCode);
  if (hasGst(form.type)) {
    body.gstRate = form.gstRate.trim() ? num(form.gstRate) : 0;
    body.supplyType = form.supplyType;
  }
  return body;
}

/** Ageing columns, in the order the server returns them. */
export const AGEING_BUCKETS: readonly { key: string; label: string }[] = [
  { key: 'current', label: 'Not yet due' },
  { key: 'd1_30', label: '1–30 days' },
  { key: 'd31_60', label: '31–60 days' },
  { key: 'd61_90', label: '61–90 days' },
  { key: 'd90plus', label: 'Over 90 days' },
];

/** A closing balance as an amount with Dr or Cr, the way a trial balance shows it. */
export function drCr(debit: unknown, credit: unknown): { amount: number; side: 'Dr' | 'Cr' | '' } {
  const d = Number(debit || 0), c = Number(credit || 0);
  if (round2(d) > 0) return { amount: d, side: 'Dr' };
  if (round2(c) > 0) return { amount: c, side: 'Cr' };
  return { amount: 0, side: '' };
}

/** yyyy-mm-dd of the first day of the financial year (1 April, as in India) that contains the date. */
export function financialYearStart(today: Date = new Date()): string {
  const year = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
  return `${year}-04-01`;
}

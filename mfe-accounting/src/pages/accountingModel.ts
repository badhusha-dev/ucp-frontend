// Rules the accounting screens share. No runtime imports, so it is unit-tested directly (node --test).
// The server checks everything again; these only explain problems before a form is sent.

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function gstinCheckCharacter(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GST_CHARS.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}

/** Empty when valid or blank, else what is wrong with the GSTIN. */
export function gstinProblem(text: string): string {
  const value = text.replace(/\s/g, '').toUpperCase();
  if (!value) return '';
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) return 'A GSTIN has 15 characters, like 29ABCDE1234F1ZW.';
  const state = Number(value.slice(0, 2));
  if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) return 'The first two digits are not a GST state code.';
  if (gstinCheckCharacter(value.slice(0, 14)) !== value[14]) return 'The last character does not match. Check for a typing mistake.';
  return '';
}

export const isHsnCode = (text: string) => /^\d{4}(\d{2}){0,2}$/.test(text.trim());

/** Places of supply: GST state codes, plus 96 for a buyer outside India (an export). */
export const PLACES_OF_SUPPLY: readonly { code: string; name: string }[] = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'],
  ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'],
  ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'],
  ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'],
  ['96', 'Outside India (export)'],
].map(([code, name]) => ({ code, name }));

export function placeName(code: string | null | undefined): string {
  return PLACES_OF_SUPPLY.find((p) => p.code === code)?.name ?? (code ?? '');
}

/**
 * A starting exchange rate for a foreign-currency entry, from the display rates set in Super Admin (1 base = r foreign),
 * as base units per one foreign unit. Empty when unknown; the person can always type the rate from their bank.
 */
export function suggestedRate(base: string, currency: string, displayRates: Record<string, number>): string {
  if (!currency || currency === base) return '1';
  const perBase = Number(displayRates[currency]);
  if (!(perBase > 0)) return '';
  return String(Math.round((1 / perBase) * 1e6) / 1e6);
}

/** What a foreign amount is in the base currency at a rate (cents, half up), as the server converts it. */
export function toBase(amount: number, rate: number): number {
  if (!(rate > 0)) return 0;
  return Math.round((amount * rate + Number.EPSILON) * 100) / 100;
}

export function rateProblem(currency: string, base: string, rate: string): string {
  if (currency === base) return '';
  if (!rate.trim()) return `Enter how many ${base} one ${currency} is worth.`;
  const value = Number(rate);
  return value > 0 && value <= 1_000_000 ? '' : 'The exchange rate must be a number above 0.';
}

/** The month before the current one, as yyyy-mm: the period usually being filed. */
export function lastMonth(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export type RefundMethod = 'UPI' | 'BANK_TRANSFER' | 'CARD' | 'CASH' | 'STORE_CREDIT';
export const REFUND_METHODS: readonly { value: RefundMethod; label: string; reference: string }[] = [
  { value: 'UPI', label: 'UPI', reference: '12-digit UTR' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer (NEFT/IMPS)', reference: 'UTR or IMPS reference' },
  { value: 'CARD', label: 'Card refund', reference: 'ARN or approval code' },
  { value: 'CASH', label: 'Cash', reference: 'Receipt number (optional)' },
  { value: 'STORE_CREDIT', label: 'Store credit', reference: 'Credit note number (optional)' },
];

/** Empty when the refund reference fits the method (same rules as the server). */
export function refundReferenceProblem(method: RefundMethod | '', reference: string): string {
  const ref = reference.replace(/\s/g, '');
  switch (method) {
    case 'UPI': return /^\d{12}$/.test(ref) ? '' : 'Enter the 12-digit UPI UTR of the refund.';
    case 'BANK_TRANSFER': return /^[A-Za-z0-9]{6,22}$/.test(ref) ? '' : 'Enter the bank UTR or IMPS reference (6 to 22 letters or digits).';
    case 'CARD': return /^[A-Za-z0-9]{6,23}$/.test(ref) ? '' : 'Enter the card refund ARN or approval code (6 to 23 letters or digits).';
    case 'CASH': case 'STORE_CREDIT': return ref.length <= 80 ? '' : 'The reference can be at most 80 characters.';
    default: return 'Choose how the refund was paid.';
  }
}

// Till rules the screens share. No runtime imports, so it is unit-tested directly (node --test).
// The server re-prices every sale from the catalog; these helpers only keep the till responsive and explain problems early.

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'OTHER';
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['CASH', 'CARD', 'UPI', 'OTHER'];
export const PAYMENT_LABELS: Record<PaymentMethod, string> = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', OTHER: 'Other' };

export interface CatalogItem {
  id: number;
  sku: string | null;
  name: string;
  price: number | string;
  imageUrl?: string | null;
  category?: string | null;
  available?: number | null;
  /** The store's HSN/SAC code and GST rate for the product (null rate: the store's tax rate). */
  hsnCode?: string | null;
  taxRatePercent?: number | string | null;
  /** Business type details from the catalog: the type, the unit the price is for and the fields shown on the tile. */
  productType?: string | null;
  unit?: string | null;
  highlights?: Record<string, string> | null;
  /** Record the serial number / IMEI of each unit sold. */
  serialRequired?: boolean;
  /** A scheduled medicine: record the prescription seen. */
  prescriptionRequired?: boolean;
}

export interface CartLine {
  productId: number;
  sku: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
  lineDiscount: number;
  available: number | null;
  /** The product's own tax rate, or null for the store's rate (used to price the cart while offline). */
  taxRatePercent?: number | null;
  hsnCode?: string | null;
  serialRequired?: boolean;
  prescriptionRequired?: boolean;
  productType?: string | null;
  unit?: string | null;
  /** One serial / IMEI per unit (serialRequired). */
  serials?: string[];
  /** Doctor and prescription number (prescriptionRequired). */
  prescriptionRef?: string;
}

/** A tender. CARD: reference = terminal approval code, cardLast4 = last 4 digits. UPI: reference = 12-digit UTR. */
export interface TenderLine { method: PaymentMethod; amount: number; reference?: string; cardLast4?: string }

export type ScreenKey = 'sell' | 'tables' | 'kitchen' | 'receipts' | 'shift' | 'products' | 'reports' | 'settings';

export const MAX_QUANTITY = 9999;

/** Rounds to cents the way the server does (half up). */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** A number typed by a person ("1,250.5", " 20 "), or NaN. */
export function parseAmount(text: string | number | null | undefined): number {
  if (typeof text === 'number') return text;
  if (text === null || text === undefined) return Number.NaN;
  const clean = String(text).replace(/[,\s]/g, '');
  if (clean === '' || !/^-?\d*(\.\d*)?$/.test(clean)) return Number.NaN;
  return Number(clean);
}

export function addToCart(cart: CartLine[], item: CatalogItem, quantity = 1): CartLine[] {
  const price = round2(Number(item.price));
  const existing = cart.findIndex((line) => line.productId === item.id);
  if (existing >= 0) {
    return cart.map((line, index) => index === existing
      ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + quantity), unitPrice: price, available: item.available ?? line.available }
      : line);
  }
  return [...cart, { productId: item.id, sku: item.sku, name: item.name, unitPrice: price, quantity: Math.min(MAX_QUANTITY, quantity), lineDiscount: 0,
    available: item.available ?? null, taxRatePercent: taxRateOf(item), hsnCode: item.hsnCode ?? null,
    ...(item.serialRequired ? { serialRequired: true, serials: [] } : {}), ...(item.prescriptionRequired ? { prescriptionRequired: true, prescriptionRef: '' } : {}),
    ...(item.productType ? { productType: item.productType } : {}), ...(item.unit ? { unit: item.unit } : {}) }];
}

// ---- Business types at the till: serial numbers / IMEI and prescriptions ----------------------------------------------

/** "IMEI" for phones, "Serial no." for other serial-tracked goods. */
export function serialLabel(line: { productType?: string | null }): string {
  return line.productType === 'MOBILES' ? 'IMEI' : 'Serial no.';
}

export function setSerial(cart: CartLine[], productId: number, index: number, value: string): CartLine[] {
  return cart.map((line) => {
    if (line.productId !== productId) return line;
    const serials = [...(line.serials ?? [])];
    while (serials.length <= index) serials.push('');
    serials[index] = value;
    return { ...line, serials: serials.slice(0, line.quantity) };
  });
}

export function setPrescription(cart: CartLine[], productId: number, value: string): CartLine[] {
  return cart.map((line) => (line.productId === productId ? { ...line, prescriptionRef: value } : line));
}

/** A 15-digit IMEI with a valid check digit (Luhn), as the server checks. */
export function validImei(text: string): boolean {
  if (!/^\d{15}$/.test(text)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(text[14 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

function cleanSerial(text: string | undefined): string {
  return (text ?? '').replace(/\s+/g, '');
}

/** What still has to be filled in before taking payment, or null. Mirrors the server's checks. */
export function cartDetailProblem(cart: CartLine[]): string | null {
  const seen = new Set<string>();
  for (const line of cart) {
    if (line.serialRequired) {
      for (let i = 0; i < line.quantity; i++) {
        const serial = cleanSerial(line.serials?.[i]);
        const label = serialLabel(line);
        if (!serial) return `Enter the ${label} of ${line.name}${line.quantity > 1 ? ` (unit ${i + 1})` : ''}.`;
        if (!/^[A-Za-z0-9][A-Za-z0-9/._-]{2,63}$/.test(serial)) return `${label} ${serial} is not valid.`;
        if (line.productType === 'MOBILES' && /^\d+$/.test(serial) && !validImei(serial)) return `${serial} is not a valid 15-digit IMEI.`;
        if (seen.has(serial.toUpperCase())) return `${label} ${serial} is entered twice.`;
        seen.add(serial.toUpperCase());
      }
    }
    if (line.prescriptionRequired && !(line.prescriptionRef ?? '').trim()) return `${line.name} needs a prescription: enter the doctor and prescription number.`;
  }
  return null;
}

/**
 * The lines sent to the server. A serial-tracked product goes as one unit per line, each with its serial, and its line
 * discount split across the units (cents to the first ones). With details false (for price quotes) serials and
 * prescriptions are left out, so typing them does not re-price the cart.
 */
export function saleLineRequests(cart: CartLine[], details = true): { productId: number; quantity: number; lineDiscount?: number; serialNumber?: string; prescriptionRef?: string }[] {
  const out: { productId: number; quantity: number; lineDiscount?: number; serialNumber?: string; prescriptionRef?: string }[] = [];
  for (const line of cart) {
    const rx = details && line.prescriptionRequired && line.prescriptionRef?.trim() ? { prescriptionRef: line.prescriptionRef.trim() } : {};
    if (line.serialRequired && line.quantity > 1) {
      const cents = Math.round(line.lineDiscount * 100);
      const base = Math.floor(cents / line.quantity);
      let extra = cents - base * line.quantity;
      for (let i = 0; i < line.quantity; i++) {
        const share = (base + (extra > 0 ? 1 : 0)) / 100;
        if (extra > 0) extra--;
        const serial = details ? cleanSerial(line.serials?.[i]) : '';
        out.push({ productId: line.productId, quantity: 1, ...(share > 0 ? { lineDiscount: share } : {}), ...(serial ? { serialNumber: serial } : {}), ...rx });
      }
      continue;
    }
    const serial = details && line.serialRequired ? cleanSerial(line.serials?.[0]) : '';
    out.push({ productId: line.productId, quantity: line.quantity, ...(line.lineDiscount > 0 ? { lineDiscount: line.lineDiscount } : {}),
      ...(serial ? { serialNumber: serial } : {}), ...rx });
  }
  return out;
}

/** Up to two tile highlights ("Google · 12 GB"), skipping the veg mark which the tile draws itself. */
export function tileHighlights(item: CatalogItem, max = 2): string {
  return Object.entries(item.highlights ?? {}).filter(([label]) => label !== 'Veg / non-veg').slice(0, max).map(([, value]) => value).join(' · ');
}

export function setQuantity(cart: CartLine[], productId: number, quantity: number): CartLine[] {
  if (!Number.isFinite(quantity) || quantity <= 0) return cart.filter((line) => line.productId !== productId);
  const whole = Math.min(MAX_QUANTITY, Math.floor(quantity));
  return cart.map((line) => line.productId === productId
    ? { ...line, quantity: whole, lineDiscount: Math.min(line.lineDiscount, round2(line.unitPrice * whole)), ...(line.serials ? { serials: line.serials.slice(0, whole) } : {}) }
    : line);
}

export function setLineDiscount(cart: CartLine[], productId: number, discount: number): CartLine[] {
  return cart.map((line) => {
    if (line.productId !== productId) return line;
    const max = round2(line.unitPrice * line.quantity);
    const value = Number.isFinite(discount) ? Math.max(0, Math.min(round2(discount), max)) : 0;
    return { ...line, lineDiscount: value };
  });
}

export function itemCount(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + line.quantity, 0);
}

/** Before tax and cart discount: what the lines add up to while the server quote is on its way. */
export function linesSubtotal(cart: CartLine[]): number {
  return round2(cart.reduce((sum, line) => sum + line.unitPrice * line.quantity - line.lineDiscount, 0));
}

/** Lines asking for more than stock-service last reported on hand. */
export function stockWarnings(cart: CartLine[]): CartLine[] {
  return cart.filter((line) => line.available !== null && line.available !== undefined && line.quantity > line.available);
}

/** The amounts a customer is likely to hand over: exact, then the next round notes. At most five, ascending. */
export function quickCashAmounts(due: number): number[] {
  const exact = round2(due);
  if (exact <= 0) return [];
  const amounts = new Set<number>([exact]);
  for (const step of [1, 5, 10, 20, 50, 100, 500, 1000, 2000]) {
    const next = Math.ceil(exact / step) * step;
    if (next > exact) amounts.add(round2(next));
    if (amounts.size >= 5) break;
  }
  return [...amounts].sort((a, b) => a - b).slice(0, 5);
}

export interface PaymentState {
  paid: number;
  remaining: number;
  change: number;
  nonCash: number;
  canComplete: boolean;
  problem: string | null;
}

/** Mirrors the server: card and other cannot exceed the total (no change from a card); cash over the total is change. */
export function paymentState(due: number, tenders: TenderLine[]): PaymentState {
  const total = round2(due);
  const cash = round2(tenders.filter((t) => t.method === 'CASH').reduce((s, t) => s + t.amount, 0));
  const nonCash = round2(tenders.filter((t) => t.method !== 'CASH').reduce((s, t) => s + t.amount, 0));
  const paid = round2(cash + nonCash);
  const remaining = round2(Math.max(0, total - paid));
  const change = round2(Math.max(0, paid - total));
  let problem: string | null = null;
  if (tenders.some((t) => !(t.amount > 0))) problem = 'Every payment must be above zero.';
  else if (nonCash > total) problem = 'Card, UPI and other payments cannot be more than the total.';
  else if (tenders.length === 0 && total > 0) problem = 'Add a payment.';
  else if (remaining > 0) problem = null;
  const canComplete = problem === null && remaining === 0 && (tenders.length > 0 || total === 0);
  return { paid, remaining, change, nonCash, canComplete, problem };
}

/** What the next tender should default to: the amount still owed. */
export function suggestedTender(due: number, tenders: TenderLine[]): number {
  return paymentState(due, tenders).remaining;
}

/** The server's refund rule: a share of the line, and the last units take whatever is left. */
export function refundPreview(lineTotal: number, quantity: number, refundedQuantity: number, refundedAmount: number, refundQuantity: number): number {
  if (refundQuantity <= 0) return 0;
  if (refundedQuantity + refundQuantity >= quantity) return round2(lineTotal - refundedAmount);
  return round2((lineTotal * refundQuantity) / quantity);
}

export function cashVariance(expected: number, counted: number): number {
  return round2(counted - expected);
}

/** Which screens this person sees, from their POS permissions (tables and kitchen only in restaurant mode). */
export function screensFor(permissions: readonly string[], restaurantMode = false): ScreenKey[] {
  const has = (p: string) => permissions.includes(p) || permissions.includes('*');
  const screens: ScreenKey[] = [];
  if (has('pos:sell')) screens.push('sell');
  if (restaurantMode && (has('pos:sell') || has('pos:manage'))) screens.push('tables', 'kitchen');
  screens.push('receipts');
  if (has('pos:shift') || has('pos:manage')) screens.push('shift');
  if (has('pos:manage')) screens.push('products');
  if (has('pos:report') || has('pos:manage')) screens.push('reports');
  if (has('pos:manage')) screens.push('settings');
  return screens;
}

export const SCREEN_LABELS: Record<ScreenKey, string> = {
  sell: 'Sell', tables: 'Tables', kitchen: 'Kitchen', receipts: 'Receipts', shift: 'Shift', products: 'Products', reports: 'Reports', settings: 'Store settings',
};

/** True for input that looks like a scanned barcode or SKU rather than a name to search for. */
export function looksLikeCode(text: string): boolean {
  const value = text.trim();
  if (value.length < 3 || /\s/.test(value)) return false;
  return /^\d{4,}$/.test(value) || (/\d/.test(value) && /^[A-Za-z0-9._-]+$/.test(value) && value === value.toUpperCase());
}

/** yyyy-mm-dd for a date in the person's own time zone. */
export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type RangeKey = 'today' | 'yesterday' | 'last7' | 'last30';
export const RANGE_LABELS: Record<RangeKey, string> = { today: 'Today', yesterday: 'Yesterday', last7: 'Last 7 days', last30: 'Last 30 days' };

export function dateRange(key: RangeKey, now: Date = new Date()): { from: string; to: string } {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const minus = (n: number) => { const d = new Date(day); d.setDate(d.getDate() - n); return d; };
  switch (key) {
    case 'yesterday': return { from: isoDate(minus(1)), to: isoDate(minus(1)) };
    case 'last7': return { from: isoDate(minus(6)), to: isoDate(day) };
    case 'last30': return { from: isoDate(minus(29)), to: isoDate(day) };
    default: return { from: isoDate(day), to: isoDate(day) };
  }
}

/** A short, human message for an API failure. */
export function problemMessage(status: number, body: unknown): string {
  const text = body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string'
    ? (body as { error: string }).error : typeof body === 'string' && body.trim() && body.length < 300 ? body.trim() : '';
  if (status === 401) return 'Your Point of Sale session has ended. Use "Switch workspace" to sign in again.';
  if (status === 403) return text || 'You do not have permission to do that.';
  if (status === 503 || status === 502 || status === 504) return text || 'Point of Sale is not reachable right now. Try again in a moment.';
  if (status === 0) return 'No connection. Check the network and try again.';
  return text || `Something went wrong (${status}).`;
}

export interface Shortage { productId: number; name: string; requested: number; available: number }

/** The details of an OUT_OF_STOCK answer, or null for any other problem. */
export function stockShortage(body: unknown): { items: Shortage[]; canOverride: boolean } | null {
  if (!body || typeof body !== 'object') return null;
  const value = body as { code?: unknown; items?: unknown; canOverride?: unknown };
  if (value.code !== 'OUT_OF_STOCK' || !Array.isArray(value.items)) return null;
  return { items: value.items as Shortage[], canOverride: value.canOverride === true };
}

// ---- Pricing (mirrors pos-service PosCalculator, so the till can price a sale while offline) ----------------------

export function taxRateOf(item: { taxRatePercent?: number | string | null }): number | null {
  const value = item.taxRatePercent;
  if (value === null || value === undefined || value === '') return null;
  const rate = Number(value);
  return Number.isFinite(rate) ? rate : null;
}

export interface PricedLine { productId: number; quantity: number; gross: number; lineDiscount: number; cartDiscountShare: number;
  taxableAmount: number; taxShare: number; taxRatePercent: number; lineTotal: number }
export interface PricedCart { lines: PricedLine[]; subtotal: number; lineDiscounts: number; cartDiscount: number; discountTotal: number;
  taxRatePercent: number; taxTotal: number; total: number; mixedTaxRates: boolean }

/** Whole cents of an amount. */
const cents = (value: number) => Math.round((value + Math.sign(value) * Number.EPSILON) * 100);

/** n / d rounded half up (n, d >= 0), exact for any size. */
function divHalfUp(n: bigint, d: bigint): bigint {
  if (d === 0n) return 0n;
  return (n * 2n + d) / (d * 2n);
}

function spreadCents(amount: number, weights: number[], total: number): number[] {
  // Server: money(amount * weight / total, 6 places HALF_UP) -> cents HALF_UP. In micro-units: amount_c * weight_c * 10^4 / total_c.
  const shares: number[] = [];
  let assigned = 0;
  weights.forEach((weight, index) => {
    let share: number;
    if (index === weights.length - 1) share = amount - assigned;
    else if (total === 0) share = 0;
    else share = Number(divHalfUp(divHalfUp(BigInt(amount) * BigInt(weight) * 10000n, BigInt(total)), 10000n));
    shares.push(share);
    assigned += share;
  });
  return shares;
}

/** Server: money(base * rate / 100, 4 places HALF_UP). base in cents, rate in basis points (1/100 %). */
function percentOfCents(baseCents: number, rateBp: number): number {
  return Number(divHalfUp(divHalfUp(BigInt(baseCents) * BigInt(rateBp), 100n), 100n));
}

/**
 * Line discounts, then the cart discount spread over the lines by value, then tax: once on the whole sale when every line
 * has the same rate, or per line when GST rates differ. The same rules and rounding as the server, so offline totals match.
 */
export function priceCart(cart: CartLine[], discountType: 'PERCENT' | 'AMOUNT', discountValue: number, storeRate: number): PricedCart {
  if (cart.length === 0) throw new Error('Add at least one item to the sale.');
  const rates = cart.map((line) => (line.taxRatePercent === null || line.taxRatePercent === undefined ? storeRate : line.taxRatePercent));
  const rateBp = rates.map((r) => Math.round(r * 100));
  const mixed = rateBp.some((r) => r !== rateBp[0]);
  const gross = cart.map((line) => cents(line.unitPrice) * line.quantity);
  const discounts = cart.map((line) => cents(line.lineDiscount));
  const nets = gross.map((g, i) => g - discounts[i]);
  const subtotal = gross.reduce((a, b) => a + b, 0);
  const lineDiscounts = discounts.reduce((a, b) => a + b, 0);
  const afterLines = subtotal - lineDiscounts;
  let cartDiscount = 0;
  if (discountValue > 0) {
    if (discountType === 'PERCENT') {
      if (discountValue > 100) throw new Error('A percentage discount cannot exceed 100%.');
      cartDiscount = percentOfCents(afterLines, Math.round(discountValue * 100));
    } else {
      cartDiscount = cents(discountValue);
      if (cartDiscount > afterLines) throw new Error('The cart discount cannot exceed the amount due.');
    }
  }
  const taxable = afterLines - cartDiscount;
  const discountShares = spreadCents(cartDiscount, nets, afterLines);
  const bases = nets.map((n, i) => n - discountShares[i]);
  let taxShares: number[];
  let tax: number;
  if (!mixed) {
    tax = percentOfCents(taxable, rateBp[0]);
    taxShares = spreadCents(tax, bases, taxable);
  } else {
    taxShares = bases.map((b, i) => percentOfCents(b, rateBp[i]));
    tax = taxShares.reduce((a, b) => a + b, 0);
  }
  const lines = cart.map((line, i) => ({ productId: line.productId, quantity: line.quantity, gross: gross[i] / 100, lineDiscount: discounts[i] / 100,
    cartDiscountShare: discountShares[i] / 100, taxableAmount: bases[i] / 100, taxShare: taxShares[i] / 100, taxRatePercent: rates[i],
    lineTotal: (bases[i] + taxShares[i]) / 100 }));
  return { lines, subtotal: subtotal / 100, lineDiscounts: lineDiscounts / 100, cartDiscount: cartDiscount / 100,
    discountTotal: (lineDiscounts + cartDiscount) / 100, taxRatePercent: mixed ? storeRate : rates[0], taxTotal: tax / 100,
    total: (taxable + tax) / 100, mixedTaxRates: mixed };
}

// ---- Payments: card slip details and UPI ---------------------------------------------------------------------------

export const isUtr = (text: string) => /^\d{12}$/.test(text.trim());
export const isApprovalCode = (text: string) => /^[A-Za-z0-9]{4,12}$/.test(text.trim());
export const isCardLast4 = (text: string) => /^\d{4}$/.test(text.trim());
export const isUpiId = (text: string) => /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$/.test(text.trim());

/** The UPI deep link a QR code carries (NPCI "upi://pay"): the customer's UPI app opens it with the amount filled in. */
export function upiPaymentUri(opts: { vpa: string; payeeName?: string | null; amount: number; note?: string; reference?: string }): string {
  const params: [string, string][] = [['pa', opts.vpa.trim()]];
  if (opts.payeeName?.trim()) params.push(['pn', opts.payeeName.trim()]);
  params.push(['am', round2(opts.amount).toFixed(2)], ['cu', 'INR']);
  if (opts.reference?.trim()) params.push(['tr', opts.reference.trim().slice(0, 35)]);
  if (opts.note?.trim()) params.push(['tn', opts.note.trim().slice(0, 50)]);
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

// ---- GST -------------------------------------------------------------------------------------------------------

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function gstinCheckCharacter(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GST_CHARS.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}

export function isGstStateCode(code: string): boolean {
  if (!/^\d{2}$/.test(code)) return false;
  const value = Number(code);
  return (value >= 1 && value <= 38) || value === 97 || value === 99;
}

/** Empty string when valid (or blank), else what is wrong with the GSTIN. */
export function gstinProblem(text: string): string {
  const value = text.replace(/\s/g, '').toUpperCase();
  if (!value) return '';
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) return 'A GSTIN has 15 characters, like 29ABCDE1234F1ZW.';
  if (!isGstStateCode(value.slice(0, 2))) return 'The first two digits are not a GST state code.';
  if (gstinCheckCharacter(value.slice(0, 14)) !== value[14]) return 'The last character does not match. Check for a typing mistake.';
  return '';
}

export const isHsnCode = (text: string) => /^\d{4}(\d{2}){0,2}$/.test(text.trim());

/** GST state and union-territory codes, for the place of supply. */
export const GST_STATES: readonly { code: string; name: string }[] = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'], ['06', 'Haryana'],
  ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'],
  ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'],
  ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'], ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'],
].map(([code, name]) => ({ code, name }));

export function stateName(code: string | null | undefined): string {
  return GST_STATES.find((s) => s.code === code)?.name ?? (code ?? '');
}

/** Common GST rates offered in settings (any rate from 0 to 100 can be typed). */
export const GST_RATE_PRESETS: readonly number[] = [0, 0.25, 3, 5, 18, 40];

/** CGST and SGST halves (CGST takes the odd paisa), or all IGST between states. */
export function splitGst(tax: number, interState: boolean): { cgst: number; sgst: number; igst: number } {
  const total = cents(tax);
  if (interState) return { cgst: 0, sgst: 0, igst: total / 100 };
  const cgst = Number(divHalfUp(BigInt(total), 2n));
  return { cgst: cgst / 100, sgst: (total - cgst) / 100, igst: 0 };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
  'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) { parts.push(`${ONES[Math.floor(n / 100)]} Hundred`); n %= 100; }
  if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '')); }
  else if (n > 0) parts.push(ONES[n]);
  return parts.join(' ');
}

/** An amount in words the Indian way (lakh, crore), as a tax invoice prints it: "Rupees One Lakh Twenty Only". */
export function rupeesInWords(amount: number): string {
  const total = cents(Math.abs(amount));
  let rupees = Math.floor(total / 100);
  const paise = total % 100;
  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000); rupees %= 100000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? rupeesInWords(crore).replace(/^Rupees | Only$/g, '') : belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
  if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
  if (rupees) parts.push(belowThousand(rupees));
  let text = parts.length ? `Rupees ${parts.join(' ')}` : '';
  if (paise) text += `${text ? ' and ' : ''}${belowThousand(paise)} Paise`;
  return `${text} Only`;
}

// ---- Offline sales ---------------------------------------------------------------------------------------------

export type OfflineStatus = 'PENDING' | 'FAILED';

/** A sale rung up while the till was offline, kept on this device until the server accepts it. */
export interface OfflineSale {
  key: string;
  createdAt: string;
  status: OfflineStatus;
  error?: string;
  /** A PRICE_CHANGED answer: the total the catalog makes it now. */
  currentTotal?: number;
  attempts: number;
  request: Record<string, unknown> & { expectedTotal?: number };
  /** The provisional receipt shown to the customer. */
  receipt: Record<string, unknown>;
}

/** The number a provisional receipt shows until the sale syncs, e.g. OFF-0426-1A2B. */
export function offlineReceiptNumber(key: string, now: Date = new Date()): string {
  const tail = key.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');
  return `OFF-${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${tail}`;
}

/** What to do with a queued sale after a sync attempt answered with this status (0 = no connection). */
export function syncOutcome(status: number, body: unknown): 'done' | 'retry' | 'failed' | 'stop' {
  if (status >= 200 && status < 300) return 'done';
  if (status === 0 || status === 502 || status === 503 || status === 504 || status === 429) return 'retry';
  if (status === 401) return 'stop';
  if (status === 409 && stockShortage(body)) return 'retry';
  return 'failed';
}

export function offlineCounts(queue: readonly OfflineSale[]): { pending: number; failed: number } {
  return { pending: queue.filter((q) => q.status === 'PENDING').length, failed: queue.filter((q) => q.status === 'FAILED').length };
}

/** Products cached for offline search: name, SKU or exact barcode/number. */
export function searchCachedProducts(items: readonly CatalogItem[], query: string, limit = 36): CatalogItem[] {
  const text = query.trim().toLowerCase();
  const found = text
    ? items.filter((i) => i.name.toLowerCase().includes(text) || (i.sku ?? '').toLowerCase().includes(text) || String(i.id) === text)
    : [...items];
  return found.slice(0, limit);
}

// ---- Restaurant ------------------------------------------------------------------------------------------------

/** Minutes since a time, for "seated 25 min" and kitchen ticket ages. */
export function minutesSince(iso: string | null | undefined, now: Date = new Date()): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now.getTime() - t) / 60000));
}

/** The order's items as the till's cart for the bill: voided items left out, the same product merged. */
export function billLines(lines: readonly { productId: number; sku: string | null; name: string; quantity: number; status: string; unitPrice: number | null }[]): CartLine[] {
  const cart: CartLine[] = [];
  for (const line of lines) {
    if (line.status === 'VOID') continue;
    const existing = cart.find((c) => c.productId === line.productId);
    if (existing) existing.quantity += line.quantity;
    else cart.push({ productId: line.productId, sku: line.sku, name: line.name, unitPrice: round2(Number(line.unitPrice ?? 0)), quantity: line.quantity,
      lineDiscount: 0, available: null });
  }
  return cart;
}

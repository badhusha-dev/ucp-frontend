// Storefront checkout rules the page shares. No runtime imports, so it is unit-tested directly (node --test).
// The server prices everything (items, coupon, tax, delivery) and re-checks every rule when the order is placed;
// these helpers keep the page responsive and explain problems before the shopper presses Place order.

export type PaymentCode = 'ONLINE' | 'COD' | 'UPI' | 'BANK_TRANSFER';

export interface PaymentOption { code: PaymentCode; available: boolean; reason?: string | null }

export interface QuoteLine { productId: number; name: string; unitPrice: number; quantity: number; lineTotal: number }

export interface Quote {
  currency: string;
  orderType: 'RETAIL' | 'RESTAURANT';
  lines: QuoteLine[];
  coupon: { code: string; valid: boolean; message?: string | null } | null;
  subtotal: number;
  discount: number;
  delivery: number;
  amountForFreeDelivery: number | null;
  taxLabel: string;
  taxRatePercent: number;
  taxIncluded: boolean;
  tax: number;
  total: number;
  minOrderAmount: number | null;
  paymentMethods: PaymentOption[];
  razorpay?: { keyId: string; testMode: boolean };
  upi?: { vpa: string; payeeName?: string | null; uri?: string | null };
  bankDetails?: string | null;
}

export interface RazorpayOrder {
  keyId: string; orderId: string; amount: number; currency: string; description: string;
  prefill: { name?: string; email?: string; contact?: string }; testMode: boolean;
}

export interface PlacedOrder {
  orderId: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  currency: string | null;
  subtotal: number | null;
  discount: number | null;
  delivery: number | null;
  tax: number | null;
  total: number;
  deliveryAddress: string | null;
  createdAt?: string;
  items: { productId: number; name: string; quantity: number; unitPrice: number }[];
  paymentReference?: string | null;
  bankDetails?: string | null;
  payBefore?: string | null;
  razorpay?: RazorpayOrder;
  paymentError?: string;
  message?: string;
}

export interface Address {
  fullName: string; phone: string; line1: string; line2: string; city: string; state: string; postalCode: string; country: string;
}

export const PAYMENT_LABELS: Record<PaymentCode, { title: string; detail: string }> = {
  ONLINE: { title: 'Pay online', detail: 'Cards, UPI, netbanking and wallets, through Razorpay' },
  COD: { title: 'Cash on delivery', detail: 'Pay when the order arrives' },
  UPI: { title: 'UPI to the store', detail: 'Scan the store’s QR code, then enter the 12-digit UTR from your UPI app' },
  BANK_TRANSFER: { title: 'Bank transfer', detail: 'Transfer to the store’s account; the order ships once it arrives' },
};

export function emptyAddress(name = ''): Address {
  return { fullName: name, phone: '', line1: '', line2: '', city: '', state: '', postalCode: '', country: '' };
}

const PHONE = /^\+?[0-9][0-9 ()-]{6,18}[0-9]$/;

/** Problems per address field, matching the server's checks. */
export function addressErrors(a: Address): Partial<Record<keyof Address, string>> {
  const e: Partial<Record<keyof Address, string>> = {};
  if (!a.fullName.trim()) e.fullName = 'Enter the name to deliver to.';
  if (!PHONE.test(a.phone.trim())) e.phone = 'Enter a phone number (8 to 20 digits).';
  if (!a.line1.trim()) e.line1 = 'Enter the street address.';
  if (!a.city.trim()) e.city = 'Enter the city.';
  if (!/^[A-Za-z0-9 -]{3,12}$/.test(a.postalCode.trim())) e.postalCode = 'Enter the PIN / postal code.';
  for (const [key, max] of [['fullName', 120], ['line1', 160], ['line2', 160], ['city', 80], ['state', 80], ['country', 60]] as const) {
    if (a[key].trim().length > max) e[key] = `Keep it under ${max} characters.`;
  }
  return e;
}

/** An entry of the shopper's address book (Profile > Address book). */
export interface SavedAddress { id: number; addressType: string; street: string; city: string; state?: string | null; postalCode: string; country: string; isDefault: boolean }

/** Shipping addresses first, the default one at the top. */
export function shippingAddresses(rows: readonly SavedAddress[]): SavedAddress[] {
  return rows.filter((r) => r.addressType !== 'BILLING').sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Fills the street part of the form from a saved address, keeping the name and phone typed. */
export function fromSaved(current: Address, saved: SavedAddress): Address {
  return { ...current, line1: saved.street, line2: '', city: saved.city, state: saved.state ?? '', postalCode: saved.postalCode,
    country: saved.country === 'IN' ? 'India' : saved.country === 'US' ? 'United States' : saved.country };
}

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

const ADDRESS_KEY = 'ucp.checkout.address';

/** The shopper's last delivery address on this device, per account. */
export function loadAddress(store: StorageLike | null, userKey: string, fallbackName = ''): Address {
  try {
    const raw = store?.getItem(`${ADDRESS_KEY}.${userKey}`);
    if (raw) return { ...emptyAddress(fallbackName), ...(JSON.parse(raw) as Partial<Address>) };
  } catch { /* ignore broken storage */ }
  return emptyAddress(fallbackName);
}

export function saveAddress(store: StorageLike | null, userKey: string, a: Address): void {
  try { store?.setItem(`${ADDRESS_KEY}.${userKey}`, JSON.stringify(a)); } catch { /* storage full or blocked */ }
}

/** A UPI transaction reference (UTR) is 12 digits; spaces are ignored. */
export function utrProblem(text: string): string | null {
  return /^\d{12}$/.test(text.replace(/\s/g, '')) ? null : 'Enter the 12-digit UTR shown in your UPI app after paying.';
}

export function quoteRequest(items: readonly { productId: number; quantity: number; name?: string }[], coupon: string, storefront: Record<string, string>) {
  return {
    items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, name: i.name })),
    ...(coupon.trim() ? { couponCode: coupon.trim() } : {}),
    ...storefront,
  };
}

export function placeRequest(opts: {
  items: readonly { productId: number; quantity: number; name?: string }[]; coupon: string; storefront: Record<string, string>;
  method: PaymentCode; address: Address | null; utr: string; expectedTotal: number; note: string;
}) {
  const a = opts.address;
  return {
    ...quoteRequest(opts.items, opts.coupon, opts.storefront),
    paymentMethod: opts.method,
    expectedTotal: opts.expectedTotal,
    ...(a ? { shippingAddress: Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.trim()])) } : {}),
    ...(opts.method === 'UPI' ? { upiReference: opts.utr.replace(/\s/g, '') } : {}),
    ...(opts.note.trim() ? { specialInstructions: opts.note.trim().slice(0, 500) } : {}),
  };
}

/** The first thing stopping the order from being placed, or null when it can be placed. */
export function placeProblem(opts: {
  signedIn: boolean; itemCount: number; quote: Quote | null; method: PaymentCode | ''; address: Address; utr: string;
}): string | null {
  if (!opts.signedIn) return 'Sign in to place your order.';
  if (opts.itemCount === 0) return 'Your cart is empty.';
  if (!opts.quote) return 'Working out your total…';
  const q = opts.quote;
  if (q.minOrderAmount !== null && q.subtotal - q.discount < q.minOrderAmount) return `The minimum order is ${q.minOrderAmount}.`;
  if (!opts.method) return 'Choose how to pay.';
  const option = q.paymentMethods.find((m) => m.code === opts.method);
  if (!option) return 'This store does not accept that payment method.';
  if (!option.available) return option.reason || 'That payment method is not available for this order.';
  if (q.orderType !== 'RESTAURANT' && Object.keys(addressErrors(opts.address)).length > 0) return 'Complete the delivery address.';
  if (opts.method === 'UPI') return utrProblem(opts.utr);
  return null;
}

/** The method to pre-select: the first one that can be used. */
export function defaultMethod(q: Quote | null, current: PaymentCode | ''): PaymentCode | '' {
  if (!q) return current;
  if (current && q.paymentMethods.some((m) => m.code === current && m.available)) return current;
  return q.paymentMethods.find((m) => m.available)?.code ?? '';
}

/** One sentence on where the payment stands after checkout. */
export function paymentStatusText(o: Pick<PlacedOrder, 'paymentMethod' | 'paymentStatus' | 'status' | 'paymentReference'>): string {
  const method = o.paymentMethod ?? '';
  if (o.paymentStatus === 'PAID') return method.startsWith('RAZORPAY') ? 'Paid online. Thank you!' : 'Payment received. Thank you!';
  if (o.status === 'CANCELLED') return 'This order was cancelled because the payment was not completed in time.';
  if (method === 'COD') return 'Pay in cash when your order arrives.';
  if (method === 'UPI') return `The store will confirm your UPI payment${o.paymentReference ? ` (UTR ${o.paymentReference})` : ''} and then process the order.`;
  if (method === 'BANK_TRANSFER') return 'Transfer the total to the bank account below. The store processes the order once the money arrives.';
  if (method === 'RAZORPAY') return 'Payment not completed yet. Use Pay now to finish paying.';
  return 'Order placed.';
}

/** Razorpay Checkout options (the browser never sees the key secret; the server verifies the signature). */
export function razorpayOptions(r: RazorpayOrder, storeName: string, onPaid: (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void,
                                onDismiss: () => void) {
  return {
    key: r.keyId,
    order_id: r.orderId,
    amount: r.amount,
    currency: r.currency,
    name: storeName,
    description: r.description,
    prefill: r.prefill,
    theme: { color: '#4F46E5' },
    handler: onPaid,
    modal: { ondismiss: onDismiss, confirm_close: true },
    retry: { enabled: true },
  };
}

/** "Pay within 24 min" style hint from the server's deadline. */
export function minutesLeft(payBefore: string | null | undefined, now: Date = new Date()): number | null {
  if (!payBefore) return null;
  const t = Date.parse(payBefore);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.ceil((t - now.getTime()) / 60000));
}

// ---- Order Management: checkout settings ---------------------------------------------------------------------------

export interface CheckoutSettingsForm {
  currency: string; taxRatePercent: string; taxLabel: string; pricesIncludeTax: boolean; deliveryFee: string; freeDeliveryOver: string;
  minOrderAmount: string; onlineEnabled: boolean; onlineWindowMinutes: string; codEnabled: boolean; codMaxAmount: string;
  upiEnabled: boolean; upiVpa: string; upiPayeeName: string; bankTransferEnabled: boolean; bankDetails: string;
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function settingsForm(row: Record<string, unknown>): CheckoutSettingsForm {
  return {
    currency: text(row.currency), taxRatePercent: text(row.taxRatePercent ?? 0), taxLabel: text(row.taxLabel || 'Tax'), pricesIncludeTax: !!row.pricesIncludeTax,
    deliveryFee: text(row.deliveryFee ?? 0), freeDeliveryOver: text(row.freeDeliveryOver), minOrderAmount: text(row.minOrderAmount),
    onlineEnabled: row.onlineEnabled !== false, onlineWindowMinutes: text(row.onlineWindowMinutes ?? 30), codEnabled: row.codEnabled !== false,
    codMaxAmount: text(row.codMaxAmount), upiEnabled: !!row.upiEnabled, upiVpa: text(row.upiVpa), upiPayeeName: text(row.upiPayeeName),
    bankTransferEnabled: !!row.bankTransferEnabled, bankDetails: text(row.bankDetails),
  };
}

const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** Problems per field, matching the server's checks. */
export function settingsProblems(f: CheckoutSettingsForm): Partial<Record<keyof CheckoutSettingsForm, string>> {
  const e: Partial<Record<keyof CheckoutSettingsForm, string>> = {};
  if (!/^[A-Za-z]{3}$/.test(f.currency.trim())) e.currency = 'Use a 3-letter code such as INR.';
  const rate = Number(f.taxRatePercent);
  if (f.taxRatePercent.trim() === '' || !Number.isFinite(rate) || rate < 0 || rate > 50) e.taxRatePercent = 'Between 0 and 50.';
  if (f.taxLabel.trim().length > 40) e.taxLabel = 'Under 40 characters.';
  if (!AMOUNT.test(f.deliveryFee.trim() || '0')) e.deliveryFee = 'An amount, 0 or more.';
  for (const k of ['freeDeliveryOver', 'minOrderAmount', 'codMaxAmount'] as const) if (f[k].trim() && !AMOUNT.test(f[k].trim())) e[k] = 'An amount, or leave empty.';
  const w = Number(f.onlineWindowMinutes);
  if (!Number.isInteger(w) || w < 10 || w > 1440) e.onlineWindowMinutes = 'Whole minutes, 10 to 1440.';
  if (f.upiEnabled && !/^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(f.upiVpa.trim())) e.upiVpa = 'Like shopname@bank.';
  if (f.bankTransferEnabled && !f.bankDetails.trim()) e.bankDetails = 'Enter the account details shoppers pay into.';
  if (!f.onlineEnabled && !f.codEnabled && !f.upiEnabled && !f.bankTransferEnabled) e.codEnabled = 'Turn on at least one way to pay.';
  return e;
}

export function settingsBody(f: CheckoutSettingsForm): Record<string, unknown> {
  const amount = (v: string) => (v.trim() === '' ? null : Number(v.trim()));
  return {
    currency: f.currency.trim().toUpperCase(), taxRatePercent: Number(f.taxRatePercent), taxLabel: f.taxLabel.trim() || 'Tax', pricesIncludeTax: f.pricesIncludeTax,
    deliveryFee: Number(f.deliveryFee.trim() || '0'), freeDeliveryOver: amount(f.freeDeliveryOver), minOrderAmount: amount(f.minOrderAmount),
    onlineEnabled: f.onlineEnabled, onlineWindowMinutes: Number(f.onlineWindowMinutes), codEnabled: f.codEnabled, codMaxAmount: amount(f.codMaxAmount),
    upiEnabled: f.upiEnabled, upiVpa: f.upiVpa.trim() || null, upiPayeeName: f.upiPayeeName.trim() || null,
    bankTransferEnabled: f.bankTransferEnabled, bankDetails: f.bankDetails.trim() || null,
  };
}

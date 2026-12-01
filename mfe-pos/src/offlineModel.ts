// Building what the till shows while offline: a local price quote and a provisional receipt (or GST invoice).
// Type-only imports, so it is unit-tested directly (node --test).
import type { GstDetails, Me, Quote, Sale, SaleRequest } from './api';
import { offlineReceiptNumber, priceCart, round2, splitGst, type CartLine, type PricedCart, type TenderLine } from './posModel.ts';

/** The server's quote shape, priced on this device. */
export function localQuote(cart: CartLine[], discountType: 'PERCENT' | 'AMOUNT', discountValue: number, me: { settings: Me['settings'] }): Quote {
  const priced = priceCart(cart, discountType, discountValue, Number(me.settings.taxRatePercent));
  const discountPercent = priced.subtotal === 0 ? 0 : round2((priced.discountTotal * 100) / priced.subtotal);
  return {
    totals: {
      lines: priced.lines.map((l) => ({ input: { productId: l.productId, quantity: l.quantity }, gross: l.gross, lineDiscount: l.lineDiscount,
        cartDiscountShare: l.cartDiscountShare, taxShare: l.taxShare, lineTotal: l.lineTotal, taxableAmount: l.taxableAmount, taxRatePercent: l.taxRatePercent })),
      subtotal: priced.subtotal, lineDiscounts: priced.lineDiscounts, cartDiscount: priced.cartDiscount, discountTotal: priced.discountTotal,
      taxRatePercent: priced.taxRatePercent, taxTotal: priced.taxTotal, total: priced.total, mixedTaxRates: priced.mixedTaxRates,
    },
    currency: me.settings.currency,
    needsDiscountPermission: priced.discountTotal > 0,
    needsManager: priced.discountTotal > 0 && discountPercent > Number(me.settings.maxCashierDiscountPercent),
    offline: true,
  };
}

export interface CustomerDetails { name?: string; customerUserId?: number; gstin?: string; placeOfSupply?: string }

/**
 * The receipt a customer gets while the till is offline. It carries a provisional number (OFF-...) and is marked as not
 * yet synced; the real receipt number is given when the server saves the sale.
 */
export function provisionalSale(opts: {
  key: string; me: Me; cart: CartLine[]; priced: PricedCart; tenders: TenderLine[]; note?: string; customer?: CustomerDetails; now?: Date;
}): Sale {
  const { key, me, cart, priced, tenders, customer } = opts;
  const now = opts.now ?? new Date();
  const s = me.settings;
  const paid = round2(tenders.reduce((sum, t) => sum + t.amount, 0));
  const gstOn = !!s.gstEnabled && !!s.gstin;
  const customerGstin = customer?.gstin?.replace(/\s/g, '').toUpperCase() || null;
  const place = customerGstin ? customerGstin.slice(0, 2) : customer?.placeOfSupply || s.stateCode || null;
  const interState = gstOn && !!place && place !== s.stateCode;
  const lines = priced.lines.map((line, index) => {
    const source = cart[index];
    const split = splitGst(line.taxShare, interState);
    return {
      id: `${key}-${index + 1}`, lineNo: index + 1, productId: line.productId, sku: source.sku, name: source.name, unitPrice: source.unitPrice,
      quantity: line.quantity, lineDiscount: line.lineDiscount, lineTotal: line.lineTotal, refundedQuantity: 0, refundedAmount: 0,
      hsnCode: source.hsnCode ?? null, taxRatePercent: line.taxRatePercent, taxableAmount: line.taxableAmount, taxAmount: line.taxShare,
      cgst: split.cgst, sgst: split.sgst, igst: split.igst,
    };
  });
  let gst: GstDetails | null = null;
  if (gstOn) {
    const rows = new Map<string, { hsnCode: string | null; taxRatePercent: number; taxableAmount: number; cgst: number; sgst: number; igst: number }>();
    for (const l of lines) {
      const k = `${l.hsnCode ?? ''}|${l.taxRatePercent}`;
      const row = rows.get(k) ?? { hsnCode: l.hsnCode, taxRatePercent: l.taxRatePercent, taxableAmount: 0, cgst: 0, sgst: 0, igst: 0 };
      row.taxableAmount = round2(row.taxableAmount + l.taxableAmount);
      row.cgst = round2(row.cgst + l.cgst); row.sgst = round2(row.sgst + l.sgst); row.igst = round2(row.igst + l.igst);
      rows.set(k, row);
    }
    const sum = (f: (l: (typeof lines)[number]) => number) => round2(lines.reduce((a, l) => a + f(l), 0));
    gst = { sellerGstin: s.gstin as string, sellerLegalName: s.legalName ?? null, sellerAddress: s.storeAddress ?? null, sellerStateCode: s.stateCode ?? null,
      placeOfSupply: place, interState, customerName: customer?.name?.trim() || null, customerGstin, taxableTotal: sum((l) => l.taxableAmount),
      cgstTotal: sum((l) => l.cgst), sgstTotal: sum((l) => l.sgst), igstTotal: sum((l) => l.igst), summary: [...rows.values()] };
  }
  return {
    id: key, receiptNumber: offlineReceiptNumber(key, now), status: 'COMPLETED', createdAt: now.toISOString(), shiftId: me.currentShift?.id ?? '',
    registerId: me.currentShift?.registerId ?? '', registerName: me.currentShift?.registerName ?? '', cashierEmail: me.email, currency: s.currency,
    subtotal: priced.subtotal, discountTotal: priced.discountTotal, taxRatePercent: priced.taxRatePercent, taxTotal: priced.taxTotal, total: priced.total,
    paidTotal: paid, changeDue: round2(Math.max(0, paid - priced.total)), refundedTotal: 0, customerNote: opts.note || null, lines,
    payments: tenders.map((t) => ({ method: t.method, amount: t.amount, reference: t.reference ?? null, cardLast4: t.cardLast4 ?? null,
      payeeVpa: t.method === 'UPI' ? s.upiVpa ?? null : null })),
    refunds: [], receiptHeader: s.receiptHeader, receiptFooter: s.receiptFooter, gst, createdOffline: true, offlineCreatedAt: now.toISOString(),
    pendingSync: true, customerName: customer?.name?.trim() || null,
  };
}

/** The request queued for the server: the same sale, marked as rung up offline, with the total the customer paid. */
export function offlineRequest(base: Omit<SaleRequest, 'offlineCreatedAt' | 'expectedTotal'>, total: number, now: Date = new Date()): SaleRequest {
  return { ...base, offlineCreatedAt: now.toISOString(), expectedTotal: round2(total) };
}

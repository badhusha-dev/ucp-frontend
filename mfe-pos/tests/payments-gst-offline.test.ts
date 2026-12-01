import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addToCart, billLines, gstinCheckCharacter, gstinProblem, isApprovalCode, isCardLast4, isHsnCode, isUpiId, isUtr, offlineReceiptNumber,
  paymentState, priceCart, rupeesInWords, screensFor, searchCachedProducts, splitGst, syncOutcome, upiPaymentUri, type CatalogItem,
} from '../src/posModel.ts';
import { localQuote, offlineRequest, provisionalSale } from '../src/offlineModel.ts';
import { encodeQr } from '../src/qr.ts';

const rice: CatalogItem = { id: 1, sku: 'RICE', name: 'Rice 5kg', price: '100.00', hsnCode: '1006', taxRatePercent: '5.00' };
const tv: CatalogItem = { id: 2, sku: 'TV', name: 'TV', price: 1000, hsnCode: '852872', taxRatePercent: null };

describe('pricing (same rules as the server)', () => {
  it('matches the server for one tax rate with a cart discount', () => {
    // pos-service test: 2 x 100 + 50, 10% off, 18% tax = 265.50
    const cart = addToCart(addToCart([], { id: 101, sku: 'TEA', name: 'Tea', price: '100.00' }, 2), { id: 102, sku: 'MUG', name: 'Mug', price: '50.00' });
    const priced = priceCart(cart, 'PERCENT', 10, 18);
    assert.equal(priced.total, 265.5);
    assert.equal(priced.taxTotal, 40.5);
    assert.equal(priced.mixedTaxRates, false);
    assert.equal(round(priced.lines.reduce((s, l) => s + l.lineTotal, 0)), priced.total);
  });

  it('taxes each line at its own GST rate when rates differ', () => {
    const priced = priceCart(addToCart(addToCart([], rice), tv), 'PERCENT', 0, 18);
    assert.equal(priced.mixedTaxRates, true);
    assert.equal(priced.taxTotal, 185);
    assert.equal(priced.total, 1285);
    assert.deepEqual(priced.lines.map((l) => l.taxRatePercent), [5, 18]);
  });

  it('keeps the single-rate rounding (tax on the whole sale)', () => {
    const cart = addToCart(addToCart([], { id: 1, sku: 'A', name: 'A', price: 33.33 }), { id: 2, sku: 'B', name: 'B', price: 33.33 });
    assert.equal(priceCart(cart, 'PERCENT', 0, 18).taxTotal, 12);   // 66.66 x 18% = 11.9988
  });

  it('a local quote flags discounts above the cashier limit', () => {
    const settings = { currency: 'INR', taxRatePercent: 0, receiptHeader: null, receiptFooter: null, maxCashierDiscountPercent: 10 };
    const quote = localQuote(addToCart([], rice), 'PERCENT', 15, { settings });
    assert.equal(quote.offline, true);
    assert.equal(quote.needsManager, true);
    assert.equal(quote.totals.total, 89.25);   // 100 - 15% = 85 + 5% GST
  });
});

describe('card and UPI', () => {
  it('validates the slip details and the UTR', () => {
    assert.ok(isApprovalCode('AB12CD'));
    assert.ok(!isApprovalCode('AB-1'));
    assert.ok(isCardLast4('4242'));
    assert.ok(!isCardLast4('42424'));
    assert.ok(isUtr('123456789012'));
    assert.ok(!isUtr('12345678901'));
    assert.ok(isUpiId('corner.store@okaxis'));
    assert.ok(!isUpiId('corner store@okaxis'));
  });

  it('builds the UPI link with the amount filled in', () => {
    const uri = upiPaymentUri({ vpa: 'cornerstore@okaxis', payeeName: 'Corner Store', amount: 1285, note: 'Store purchase' });
    assert.equal(uri, 'upi://pay?pa=cornerstore%40okaxis&pn=Corner%20Store&am=1285.00&cu=INR&tn=Store%20purchase');
  });

  it('counts UPI as a non-cash payment that cannot exceed the total', () => {
    assert.equal(paymentState(100, [{ method: 'UPI', amount: 120 }]).problem, 'Card, UPI and other payments cannot be more than the total.');
    assert.equal(paymentState(100, [{ method: 'UPI', amount: 60 }, { method: 'CASH', amount: 50 }]).change, 10);
  });

  it('encodes a UPI link as a QR code of a sensible size', () => {
    const q = encodeQr(upiPaymentUri({ vpa: 'cornerstore@okaxis', payeeName: 'Corner Store', amount: 99999.99, note: 'Store purchase' }));
    assert.ok(q.version >= 4 && q.version <= 8);
    assert.equal(q.modules.length, q.size);
    // Finder pattern corners are dark, the separator next to them light.
    assert.equal(q.modules[0][0], true);
    assert.equal(q.modules[7][7], false);
  });
});

describe('GST', () => {
  it('checks GSTINs with the mod-36 check character', () => {
    assert.equal(gstinCheckCharacter('27AAPFU0939F1Z'), 'V');
    assert.equal(gstinProblem('27AAPFU0939F1ZV'), '');
    assert.match(gstinProblem('27AAPFU0939F1ZW'), /does not match/);
    assert.match(gstinProblem('27AAPFU0939'), /15 characters/);
    assert.match(gstinProblem('45AAPFU0939F1ZV'), /state code/);
    assert.ok(isHsnCode('1006') && isHsnCode('998314') && !isHsnCode('10061'));
  });

  it('splits CGST/SGST with the odd paisa on CGST, or charges IGST', () => {
    assert.deepEqual(splitGst(4.51, false), { cgst: 2.26, sgst: 2.25, igst: 0 });
    assert.deepEqual(splitGst(4.51, true), { cgst: 0, sgst: 0, igst: 4.51 });
  });

  it('writes amounts in words the Indian way', () => {
    assert.equal(rupeesInWords(1285), 'Rupees One Thousand Two Hundred Eighty Five Only');
    assert.equal(rupeesInWords(120000.5), 'Rupees One Lakh Twenty Thousand and Fifty Paise Only');
    assert.equal(rupeesInWords(25000000), 'Rupees Two Crore Fifty Lakh Only');
    assert.equal(rupeesInWords(0), 'Rupees Zero Only');
  });
});

describe('offline sales', () => {
  const me = {
    userId: 2, email: 'cashier@corner.test', role: 'CASHIER', tenantId: 't-1', permissions: ['pos:sell'],
    currentShift: { id: 's-1', registerId: 'r-1', registerName: 'Front counter', status: 'OPEN' as const, openedBy: 2, openedByEmail: null, openedAt: '',
      openingFloat: 0, closedAt: null, expectedCash: null, countedCash: null, cashVariance: null, closeNote: null },
    settings: { currency: 'INR', taxRatePercent: 18, receiptHeader: 'Corner Store', receiptFooter: null, maxCashierDiscountPercent: 10,
      gstEnabled: true, gstin: '29ABCDE1234F1ZW', legalName: 'Corner Store Pvt Ltd', stateCode: '29', upiVpa: 'cornerstore@okaxis' },
    registers: [],
  };

  it('prints a provisional GST invoice that adds up', () => {
    const cart = addToCart(addToCart([], rice), tv);
    const priced = priceCart(cart, 'PERCENT', 0, 18);
    const now = new Date(2026, 10, 26, 12, 0);
    const sale = provisionalSale({ key: 'pos-abcd-12ef', me, cart, priced, tenders: [{ method: 'UPI', amount: 1285, reference: '123456789012' }],
      customer: { gstin: '33ABCDE1234F1Z7', name: 'Chennai Traders' }, now });
    assert.equal(sale.receiptNumber, 'OFF-1126-12EF');
    assert.equal(sale.pendingSync, true);
    assert.equal(sale.gst?.interState, true);
    assert.equal(sale.gst?.igstTotal, 185);
    assert.equal(sale.gst?.summary.length, 2);
    assert.equal(sale.lines[0].hsnCode, '1006');
    assert.equal(sale.payments[0].payeeVpa, 'cornerstore@okaxis');
  });

  it('queues the request with the time and the total the customer paid', () => {
    const now = new Date('2026-11-26T06:30:00Z');
    const request = offlineRequest({ lines: [{ productId: 1, quantity: 1 }], cartDiscountType: 'PERCENT', cartDiscountValue: 0, payments: [], idempotencyKey: 'k' }, 105.004, now);
    assert.equal(request.offlineCreatedAt, '2026-11-26T06:30:00.000Z');
    assert.equal(request.expectedTotal, 105);
  });

  it('decides what to do after a sync attempt', () => {
    assert.equal(syncOutcome(201, {}), 'done');
    assert.equal(syncOutcome(0, null), 'retry');
    assert.equal(syncOutcome(503, null), 'retry');
    assert.equal(syncOutcome(401, null), 'stop');
    assert.equal(syncOutcome(409, { code: 'PRICE_CHANGED' }), 'failed');
    assert.equal(syncOutcome(400, { error: 'Shift closed' }), 'failed');
  });

  it('searches the products saved for offline use', () => {
    assert.deepEqual(searchCachedProducts([rice, tv], 'rice').map((i) => i.id), [1]);
    assert.deepEqual(searchCachedProducts([rice, tv], '2').map((i) => i.id), [2]);
    assert.equal(offlineReceiptNumber('x', new Date(2026, 0, 5)), 'OFF-0105-000X');
  });
});

describe('restaurant', () => {
  it('shows Tables and Kitchen only in restaurant mode', () => {
    assert.deepEqual(screensFor(['pos:sell'], false), ['sell', 'receipts']);
    assert.deepEqual(screensFor(['pos:sell'], true), ['sell', 'tables', 'kitchen', 'receipts']);
  });

  it('bills the order without voided items, merging the same dish', () => {
    const cart = billLines([
      { productId: 5, sku: 'DOSA', name: 'Dosa', quantity: 1, status: 'SENT', unitPrice: 80 },
      { productId: 6, sku: 'COF', name: 'Coffee', quantity: 2, status: 'VOID', unitPrice: 30 },
      { productId: 5, sku: 'DOSA', name: 'Dosa', quantity: 2, status: 'NEW', unitPrice: 80 },
    ]);
    assert.deepEqual(cart.map((l) => [l.productId, l.quantity]), [[5, 3]]);
  });
});

function round(value: number) { return Math.round(value * 100) / 100; }

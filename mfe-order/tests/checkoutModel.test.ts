import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addressErrors, defaultMethod, emptyAddress, fromSaved, loadAddress, minutesLeft, paymentStatusText, placeProblem, placeRequest, quoteRequest,
  razorpayOptions, saveAddress, settingsBody, settingsForm, settingsProblems, shippingAddresses, utrProblem, type Quote,
} from '../src/checkoutModel.ts';

const address = { fullName: 'Asha Rao', phone: '+91 98450 12345', line1: '12 MG Road', line2: '', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'India' };
const quote: Quote = {
  currency: 'INR', orderType: 'RETAIL', lines: [], coupon: null, subtotal: 600, discount: 60, delivery: 0, amountForFreeDelivery: null, taxLabel: 'GST',
  taxRatePercent: 5, taxIncluded: false, tax: 27, total: 567, minOrderAmount: null,
  paymentMethods: [{ code: 'ONLINE', available: false, reason: 'Online payment is not set up yet.' }, { code: 'COD', available: true }, { code: 'UPI', available: true }],
};

describe('checkout address', () => {
  it('matches the server rules', () => {
    assert.deepEqual(addressErrors(address), {});
    assert.deepEqual(Object.keys(addressErrors(emptyAddress())).sort(), ['city', 'fullName', 'line1', 'phone', 'postalCode']);
    assert.ok(addressErrors({ ...address, phone: '12' }).phone);
    assert.ok(addressErrors({ ...address, postalCode: '5!' }).postalCode);
  });

  it('remembers the last address per account and fills from the address book', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    saveAddress(store, '7', address);
    assert.equal(loadAddress(store, '7').city, 'Bengaluru');
    assert.equal(loadAddress(store, '8', 'Ravi').fullName, 'Ravi');
    assert.equal(loadAddress({ getItem: () => '{bad', setItem: () => undefined }, '7').line1, '');
    const book = shippingAddresses([
      { id: 1, addressType: 'BILLING', street: 'Bill St', city: 'X', postalCode: '1', country: 'IN', isDefault: true },
      { id: 2, addressType: 'SHIPPING', street: 'Ship St', city: 'Pune', postalCode: '411001', country: 'IN', isDefault: false },
      { id: 3, addressType: 'SHIPPING', street: 'Home St', city: 'Mumbai', postalCode: '400001', country: 'IN', isDefault: true },
    ]);
    assert.deepEqual(book.map((b) => b.id), [3, 2]);
    const filled = fromSaved(address, book[0]);
    assert.equal(filled.fullName, 'Asha Rao');
    assert.deepEqual([filled.line1, filled.city, filled.postalCode, filled.country], ['Home St', 'Mumbai', '400001', 'India']);
  });
});

describe('placing the order', () => {
  it('names the first problem, in order', () => {
    const base = { signedIn: true, itemCount: 2, quote, method: 'COD' as const, address, utr: '' };
    assert.equal(placeProblem({ ...base, signedIn: false }), 'Sign in to place your order.');
    assert.equal(placeProblem({ ...base, itemCount: 0 }), 'Your cart is empty.');
    assert.match(placeProblem({ ...base, quote: null }) ?? '', /Working out/);
    assert.equal(placeProblem({ ...base, method: '' }), 'Choose how to pay.');
    assert.equal(placeProblem({ ...base, method: 'ONLINE' }), 'Online payment is not set up yet.');
    assert.equal(placeProblem({ ...base, method: 'BANK_TRANSFER' }), 'This store does not accept that payment method.');
    assert.equal(placeProblem({ ...base, address: emptyAddress() }), 'Complete the delivery address.');
    assert.equal(placeProblem({ ...base, address: emptyAddress(), quote: { ...quote, orderType: 'RESTAURANT' } }), null);
    assert.match(placeProblem({ ...base, method: 'UPI', utr: '123' }) ?? '', /12-digit UTR/);
    assert.equal(placeProblem({ ...base, method: 'UPI', utr: '4123 5678 9012' }), null);
    assert.match(placeProblem({ ...base, quote: { ...quote, minOrderAmount: 600 } }) ?? '', /minimum order is 600/);
    assert.equal(placeProblem(base), null);
  });

  it('picks the first usable method and keeps a usable choice', () => {
    assert.equal(defaultMethod(quote, ''), 'COD');
    assert.equal(defaultMethod(quote, 'UPI'), 'UPI');
    assert.equal(defaultMethod(quote, 'ONLINE'), 'COD');
    assert.equal(defaultMethod(null, 'UPI'), 'UPI');
    assert.equal(utrProblem('412356789012'), null);
  });

  it('builds the quote and order requests', () => {
    const items = [{ productId: 1, quantity: 2, name: 'Tea', price: 1 }];
    assert.deepEqual(quoteRequest(items, ' TEN ', { storefront: 'shop' }), { items: [{ productId: 1, quantity: 2, name: 'Tea' }], couponCode: 'TEN', storefront: 'shop' });
    assert.deepEqual(quoteRequest(items, '', {}), { items: [{ productId: 1, quantity: 2, name: 'Tea' }] });
    const body = placeRequest({ items, coupon: '', storefront: {}, method: 'UPI', address: { ...address, city: ' Bengaluru ' }, utr: '4123 5678 9012', expectedTotal: 567, note: '  Ring the bell ' });
    assert.equal(body.paymentMethod, 'UPI');
    assert.equal(body.upiReference, '412356789012');
    assert.equal(body.expectedTotal, 567);
    assert.equal((body.shippingAddress as Record<string, string>).city, 'Bengaluru');
    assert.equal(body.specialInstructions, 'Ring the bell');
    const restaurant = placeRequest({ items, coupon: '', storefront: {}, method: 'COD', address: null, utr: '', expectedTotal: 1, note: '' });
    assert.equal('shippingAddress' in restaurant, false);
    assert.equal('upiReference' in restaurant, false);
  });
});

describe('after checkout', () => {
  it('explains where the payment stands', () => {
    assert.equal(paymentStatusText({ paymentMethod: 'RAZORPAY_UPI', paymentStatus: 'PAID', status: 'PAYMENT_CONFIRMED' }), 'Paid online. Thank you!');
    assert.match(paymentStatusText({ paymentMethod: 'RAZORPAY', paymentStatus: 'PENDING', status: 'PAYMENT_PENDING' }), /Pay now/);
    assert.match(paymentStatusText({ paymentMethod: 'RAZORPAY', paymentStatus: 'PENDING', status: 'CANCELLED' }), /cancelled/);
    assert.match(paymentStatusText({ paymentMethod: 'UPI', paymentStatus: 'PENDING', status: 'PAYMENT_PENDING', paymentReference: '412356789012' }), /UTR 412356789012/);
    assert.match(paymentStatusText({ paymentMethod: 'COD', paymentStatus: 'PENDING', status: 'PLACED' }), /cash/);
    assert.equal(minutesLeft('2026-11-28T10:30:00', new Date('2026-11-28T10:05:30')), 25);
    assert.equal(minutesLeft('2026-11-28T10:00:00', new Date('2026-11-28T10:05:00')), 0);
    assert.equal(minutesLeft(null), null);
  });

  it('gives Razorpay only the key id and order', () => {
    const o = razorpayOptions({ keyId: 'rzp_test_x', orderId: 'order_1', amount: 56700, currency: 'INR', description: 'Order #5', prefill: { name: 'Asha' }, testMode: true },
      'Shop', () => undefined, () => undefined);
    assert.equal(o.key, 'rzp_test_x');
    assert.equal(o.order_id, 'order_1');
    assert.equal(o.amount, 56700);
    assert.equal(JSON.stringify(o).includes('secret'), false);
  });
});

describe('checkout settings form', () => {
  it('round-trips and checks values like the server', () => {
    const f = settingsForm({ currency: 'INR', taxRatePercent: 5, taxLabel: 'GST', deliveryFee: 49, freeDeliveryOver: null, onlineEnabled: true, onlineWindowMinutes: 30, codEnabled: true });
    assert.deepEqual(settingsProblems(f), {});
    assert.equal(settingsBody(f).freeDeliveryOver, null);
    assert.equal(settingsBody({ ...f, codMaxAmount: '2000' }).codMaxAmount, 2000);
    assert.ok(settingsProblems({ ...f, taxRatePercent: '60' }).taxRatePercent);
    assert.ok(settingsProblems({ ...f, upiEnabled: true, upiVpa: 'nope' }).upiVpa);
    assert.ok(settingsProblems({ ...f, bankTransferEnabled: true }).bankDetails);
    assert.ok(settingsProblems({ ...f, onlineEnabled: false, codEnabled: false }).codEnabled);
    assert.ok(settingsProblems({ ...f, onlineWindowMinutes: '5' }).onlineWindowMinutes);
    assert.ok(settingsProblems({ ...f, currency: 'RUPEE' }).currency);
  });
});

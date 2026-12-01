import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addToCart, cartDetailProblem, saleLineRequests, serialLabel, setPrescription, setQuantity, setSerial, tileHighlights, validImei, type CatalogItem,
} from '../src/posModel.ts';

const phone: CatalogItem = { id: 7, sku: 'PIX9', name: 'Pixel 9', price: 1000, productType: 'MOBILES', unit: 'piece', serialRequired: true,
  highlights: { Brand: 'Google', RAM: '12 GB', Warranty: '12 months' } };
const medicine: CatalogItem = { id: 8, sku: 'AMOX', name: 'Amoxicillin', price: 95, productType: 'PHARMACY', prescriptionRequired: true };
const dish: CatalogItem = { id: 9, sku: 'PT', name: 'Paneer tikka', price: 280, highlights: { 'Veg / non-veg': 'Veg', 'Spice level': 'Medium' } };
const IMEI = '352099001761481';

describe('serial numbers and prescriptions at the till', () => {
  it('checks IMEIs with the Luhn digit', () => {
    assert.equal(validImei(IMEI), true);
    assert.equal(validImei('352099001761482'), false);
    assert.equal(validImei('12345'), false);
    assert.equal(serialLabel({ productType: 'MOBILES' }), 'IMEI');
    assert.equal(serialLabel({ productType: 'ELECTRONICS' }), 'Serial no.');
  });

  it('asks for one serial per unit and the prescription before payment', () => {
    let cart = addToCart(addToCart([], phone, 2), medicine);
    assert.match(cartDetailProblem(cart) ?? '', /IMEI of Pixel 9 \(unit 1\)/);
    cart = setSerial(cart, 7, 0, IMEI);
    cart = setSerial(cart, 7, 1, IMEI);
    assert.match(cartDetailProblem(cart) ?? '', /entered twice/);
    cart = setSerial(cart, 7, 1, '352099001761482');
    assert.match(cartDetailProblem(cart) ?? '', /not a valid 15-digit IMEI/);
    cart = setSerial(cart, 7, 1, 'SN-ABC-123');
    assert.match(cartDetailProblem(cart) ?? '', /needs a prescription/);
    cart = setPrescription(cart, 8, 'Dr Rao, Rx 4471');
    assert.equal(cartDetailProblem(cart), null);
    // Lowering the quantity drops the extra serial.
    assert.deepEqual(setQuantity(cart, 7, 1)[0].serials, [IMEI]);
  });

  it('sends serial products one unit per line with the line discount split', () => {
    let cart = addToCart([], phone, 3);
    cart = cart.map((l) => ({ ...l, lineDiscount: 10 }));
    cart = setSerial(setSerial(setSerial(cart, 7, 0, ' 3520 9900 1761 481 '), 7, 1, 'B2'), 7, 2, 'C3');
    const lines = saleLineRequests(cart);
    assert.equal(lines.length, 3);
    assert.deepEqual(lines.map((l) => l.serialNumber), [IMEI, 'B2', 'C3']);
    assert.deepEqual(lines.map((l) => l.lineDiscount), [3.34, 3.33, 3.33]);
    assert.ok(saleLineRequests(cart, false).every((l) => l.serialNumber === undefined && l.quantity === 1));
    const plain = saleLineRequests(addToCart(addToCart([], dish, 2), medicine));
    assert.deepEqual(plain, [{ productId: 9, quantity: 2 }, { productId: 8, quantity: 1 }]);
  });

  it('shows two highlights on the tile, without the veg mark the tile draws itself', () => {
    assert.equal(tileHighlights(phone), 'Google · 12 GB');
    assert.equal(tileHighlights(dish), 'Medium');
    assert.equal(tileHighlights(medicine), '');
  });
});

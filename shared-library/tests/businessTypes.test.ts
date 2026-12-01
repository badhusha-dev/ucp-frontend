import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  attributeForm, attributesRequest, displayValue, findType, foodMark, gstHint, removedTypesInUse, setupProblem, setupRequest, toggleHidden, usableTypes,
  validateAttributes, variantPresets, withDerivedFields, type BusinessType, type CatalogSettings, type TypeField,
} from '../src/ui/businessTypes.ts';
import { emptyProductForm, formFromProduct, productRequest, validateProductForm } from '../src/ui/productCatalog.ts';

const field = (key: string, kind: TypeField['kind'], extra: Partial<TypeField> = {}): TypeField =>
  ({ key, label: key.replace('_', ' '), kind, options: [], unit: null, required: false, storefront: true, pos: false, hint: null, ...extra });

const restaurant: BusinessType = {
  code: 'RESTAURANT', name: 'Restaurant & cafe', description: 'Dishes', colorLabel: 'Variant', colorPresets: [], sizeLabel: 'Portion', sizePresets: ['Half', 'Full'],
  defaultUnit: 'plate', units: ['plate', 'bowl'], suggestedGstRate: 5, suggestedHsn: '996331', gstNote: 'Usually 5%.', serialTracking: false, prescriptionCheck: false,
  fields: [
    field('food_type', 'CHOICE', { options: ['Veg', 'Non-veg', 'Egg'], required: true, pos: true, label: 'Veg / non-veg' }),
    field('prep_minutes', 'WHOLE', { unit: 'min' }),
    field('net_quantity', 'NUMBER', { unit: 'g' }),
    field('allergens', 'MULTI_CHOICE', { options: ['Milk', 'Nuts'] }),
    field('jain', 'YES_NO'),
  ],
};
const pharmacy: BusinessType = { ...restaurant, code: 'PHARMACY', name: 'Pharmacy', prescriptionCheck: true, fields: [field('schedule', 'CHOICE', { options: ['OTC', 'H'] }), field('prescription_required', 'YES_NO')] };
const general: BusinessType = { ...restaurant, code: 'GENERAL', name: 'General store', fields: [], colorLabel: 'Colour', sizeLabel: 'Size', sizePresets: [], suggestedGstRate: null, suggestedHsn: null, gstNote: null };

const settings: CatalogSettings = {
  mainType: 'RESTAURANT', extraTypes: [], hiddenFields: [], types: [restaurant, pharmacy], productsByType: { RESTAURANT: 4, PHARMACY: 2 }, configured: true,
};

describe('business setup', () => {
  it('offers the client types, keeps a dropped type on products that have it, and flags products left on removed types', () => {
    assert.deepEqual(usableTypes(settings).map((t) => t.code), ['RESTAURANT']);
    assert.deepEqual(usableTypes(settings, 'PHARMACY').map((t) => t.code), ['RESTAURANT', 'PHARMACY']);
    assert.equal(findType(settings, '')?.code, 'RESTAURANT');
    assert.equal(findType(null, 'RESTAURANT'), null);
    assert.deepEqual(removedTypesInUse(settings, 'RESTAURANT', []), [{ code: 'PHARMACY', count: 2 }]);
    assert.deepEqual(removedTypesInUse(settings, 'RESTAURANT', ['PHARMACY']), []);
  });

  it('checks and cleans the setup request', () => {
    assert.equal(setupProblem('', []), 'Choose the main kind of business.');
    // A client may sell every kind: no cap on extra types.
    assert.equal(setupProblem('GENERAL', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']), '');
    assert.equal(setupProblem('RESTAURANT', ['RESTAURANT', 'BAKERY_SNACKS']), '');
    const everyKind = ['RESTAURANT', 'BAKERY_SNACKS', 'GROCERY', 'CLOTHING', 'FOOTWEAR', 'ELECTRONICS', 'MOBILES',
      'PHARMACY', 'JEWELLERY', 'BEAUTY', 'FURNITURE', 'BOOKS', 'HARDWARE', 'TOYS', 'SPORTS'];
    assert.deepEqual(setupRequest('GENERAL', ['GENERAL', ...everyKind], []).extraTypes, everyKind);
    assert.deepEqual(setupRequest('RESTAURANT', ['RESTAURANT', 'BAKERY_SNACKS', 'BAKERY_SNACKS'], ['RESTAURANT.calories', 'CLOTHING.fit']),
      { mainType: 'RESTAURANT', extraTypes: ['BAKERY_SNACKS'], hiddenFields: ['RESTAURANT.calories'] });
    assert.deepEqual(toggleHidden(['A.x'], 'A', 'x'), []);
    assert.deepEqual(toggleHidden([], 'A', 'x'), ['A.x']);
  });
});

describe('product fields', () => {
  it('validates required fields, numbers and whole numbers', () => {
    assert.deepEqual(Object.keys(validateAttributes(restaurant, {})), ['food_type']);
    const errors = validateAttributes(restaurant, { food_type: 'Veg', prep_minutes: '2.5', net_quantity: 'abc' });
    assert.equal(errors.prep_minutes, 'Use a whole number.');
    assert.equal(errors.net_quantity, 'Use a number, 0 or more.');
    assert.deepEqual(validateAttributes(restaurant, { food_type: 'Veg', prep_minutes: '20', net_quantity: '1,250.5' }), {});
    assert.deepEqual(validateAttributes(null, {}), {});
  });

  it('turns server values into form values and back, leaving out blanks and other types’ fields', () => {
    const form = attributeForm({ food_type: 'Veg', prep_minutes: 15, jain: true, allergens: ['Milk'], spare: null });
    assert.deepEqual(form, { food_type: 'Veg', prep_minutes: '15', jain: 'yes', allergens: ['Milk'] });
    assert.deepEqual(attributesRequest(restaurant, { ...form, net_quantity: ' ', other: 'x', allergens: [] }), { food_type: 'Veg', prep_minutes: '15', jain: 'yes' });
  });

  it('marks scheduled medicines as needing a prescription', () => {
    assert.equal(withDerivedFields(pharmacy, { schedule: 'H' }).prescription_required, 'yes');
    assert.equal(withDerivedFields(pharmacy, { schedule: 'OTC' }).prescription_required, undefined);
    assert.equal(withDerivedFields(restaurant, { schedule: 'H' }).prescription_required, undefined);
  });

  it('reads values for display, the veg mark, variant presets and the GST hint', () => {
    assert.equal(displayValue(field('w', 'NUMBER', { unit: 'g' }), 250), '250 g');
    assert.equal(displayValue(field('m', 'NUMBER', { unit: '%' }), 12), '12%');
    assert.equal(displayValue(field('a', 'MULTI_CHOICE'), ['Milk', 'Nuts']), 'Milk, Nuts');
    assert.equal(displayValue(field('j', 'YES_NO'), 'yes'), 'Yes');
    assert.equal(foodMark({ food_type: 'Non-veg' }), 'non-veg');
    assert.equal(foodMark({}), null);
    assert.deepEqual(variantPresets(restaurant), { colorLabel: 'Variant', sizeLabel: 'Portion', colors: '', sizes: 'Half, Full' });
    assert.deepEqual(variantPresets(null), { colorLabel: 'Colour', sizeLabel: 'Size', colors: '', sizes: '' });
    assert.equal(gstHint(restaurant), 'Suggested GST 5% · HSN 996331. Usually 5%.');
    assert.equal(gstHint(general), '');
  });

  it('sends the type, unit and fields with the product only when a type is chosen', () => {
    const base = { ...emptyProductForm(), name: 'Paneer tikka', price: '280' };
    assert.equal(productRequest(base, { stock: false }).productType, undefined);
    const body = productRequest({ ...base, productType: 'RESTAURANT', saleUnit: 'plate', attributes: { food_type: 'Veg', stray: 'x', jain: '' } }, { stock: false, type: restaurant });
    assert.equal(body.productType, 'RESTAURANT');
    assert.equal(body.saleUnit, 'plate');
    assert.deepEqual(body.attributes, { food_type: 'Veg' });
    assert.deepEqual(validateProductForm(base, { stock: false }), {});
    const loaded = formFromProduct({ id: 1, name: 'Tea', price: 10, active: true, productType: 'RESTAURANT', saleUnit: 'cup', attributes: { jain: false } }, []);
    assert.deepEqual([loaded.productType, loaded.saleUnit, loaded.attributes], ['RESTAURANT', 'cup', { jain: 'no' }]);
  });
});

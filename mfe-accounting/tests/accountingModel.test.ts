import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  gstinCheckCharacter, gstinProblem, isHsnCode, lastMonth, placeName, rateProblem, refundReferenceProblem, suggestedRate, toBase,
} from '../src/pages/accountingModel.ts';

describe('GST', () => {
  it('checks GSTINs with the mod-36 check character', () => {
    assert.equal(gstinCheckCharacter('27AAPFU0939F1Z'), 'V');
    assert.equal(gstinProblem('27aapfu0939f1zv'), '');
    assert.match(gstinProblem('27AAPFU0939F1ZW'), /does not match/);
    assert.match(gstinProblem('45AAPFU0939F1ZV'), /state code/);
    assert.equal(gstinProblem(''), '');
  });
  it('knows HSN codes and places of supply', () => {
    assert.ok(isHsnCode('1006') && isHsnCode('85287200') && !isHsnCode('100'));
    assert.equal(placeName('96'), 'Outside India (export)');
    assert.equal(placeName('29'), 'Karnataka');
  });
});

describe('multi-currency', () => {
  it('suggests a rate from the display rates and converts like the server', () => {
    assert.equal(suggestedRate('INR', 'INR', {}), '1');
    assert.equal(suggestedRate('INR', 'USD', { USD: 0.012 }), '83.333333');
    assert.equal(suggestedRate('INR', 'EUR', {}), '');
    assert.equal(toBase(100, 83.25), 8325);
    assert.equal(toBase(33.33, 1.005), 33.5);
    assert.equal(rateProblem('USD', 'INR', ''), 'Enter how many INR one USD is worth.');
    assert.equal(rateProblem('INR', 'INR', ''), '');
    assert.match(rateProblem('USD', 'INR', '-2'), /above 0/);
  });
  it('defaults the filing month to last month', () => {
    assert.equal(lastMonth(new Date(2026, 0, 15)), '2025-12');
    assert.equal(lastMonth(new Date(2026, 10, 26)), '2026-10');
  });
});

describe('refunds', () => {
  it('needs the reference that fits the refund method', () => {
    assert.equal(refundReferenceProblem('UPI', '4321 5678 9012'), '');
    assert.match(refundReferenceProblem('UPI', '1234'), /12-digit/);
    assert.equal(refundReferenceProblem('BANK_TRANSFER', 'N123456789'), '');
    assert.match(refundReferenceProblem('CARD', 'AB1'), /ARN/);
    assert.equal(refundReferenceProblem('CASH', ''), '');
    assert.match(refundReferenceProblem('', ''), /Choose/);
  });
});

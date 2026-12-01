import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addCombinations, bulkChange, bulkProblem, bulkSummary, emptyVariantRow, importFileProblem, importHeadline, importRowsForReview, optionList,
  validateVariantRows, variantLabel, variantRequests, variantRowsFrom, variantStockTotal, type ImportReport,
} from '../src/ui/productCatalog.ts';

describe('variants', () => {
  it('creates the missing colour x size combinations with suggested SKUs', () => {
    const rows = addCombinations([], optionList('Black, white; black'), optionList('M,L'), 'ts-classic', '499');
    assert.deepEqual(rows.map((r) => r.sku), ['TSCLASSIC-BLACK-M', 'TSCLASSIC-BLACK-L', 'TSCLASSIC-WHITE-M', 'TSCLASSIC-WHITE-L']);
    assert.equal(rows[0].price, '499');
    const again = addCombinations(rows, ['Black', 'Red'], ['M'], 'ts-classic', '499');
    assert.equal(again.length, 5);
    assert.equal(again[4].sku, 'TSCLASSIC-RED-M');
    assert.equal(variantLabel('Black', ''), 'Black');
  });

  it('loads stored variants and only sends stock that changed', () => {
    const rows = variantRowsFrom([{ id: 4, sku: 'A-M', name: 'Black / M', color: 'Black', size: 'M', price: 549, stockQuantity: 5 }]);
    assert.equal(rows[0].name, '');
    assert.equal(variantRequests(rows, { stock: true })[0].stockQuantity, undefined);
    rows[0].stock = '7';
    const body = variantRequests([...rows, { ...emptyVariantRow('499'), sku: 'A-L', size: 'L', stock: '2' }], { stock: true });
    assert.deepEqual(body[0], { id: 4, sku: 'A-M', name: null, color: 'Black', size: 'M', price: 549, imageUrl: null, stockQuantity: 7 });
    assert.equal(body[1].stockQuantity, 2);
    assert.equal(variantRequests(rows, { stock: false })[0].stockQuantity, undefined);
    assert.equal(variantStockTotal(rows), 7);
  });

  it('explains mistakes before saving', () => {
    const a = { ...emptyVariantRow(), sku: 'X-1', color: 'Red' };
    const b = { ...emptyVariantRow(), sku: 'x-1', color: 'Blue' };
    const c = { ...emptyVariantRow(), sku: 'X-3', color: 'red' };
    const d = { ...emptyVariantRow(), sku: 'X-4' };
    const e = { ...emptyVariantRow(), sku: 'TS', size: 'S' };
    const errors = validateVariantRows([a, b, c, d, e], { stock: true, productSku: 'ts' });
    assert.match(errors[b.key], /used twice/);
    assert.match(errors[c.key], /listed twice/);
    assert.match(errors[d.key], /colour, a size or a name/);
    assert.match(errors[e.key], /different from the product/);
    assert.equal(errors[a.key], undefined);
  });
});

describe('bulk edit', () => {
  it('checks the value for each action and builds the request', () => {
    assert.equal(bulkProblem('PRICE_PERCENT', '10', 3), '');
    assert.match(bulkProblem('PRICE_PERCENT', '-95', 3), /-90 to 1000/);
    assert.equal(bulkProblem('PRICE_AMOUNT', '-15', 1), '');
    assert.match(bulkProblem('PRICE_SET', '-1', 1), /0 or more/);
    assert.equal(bulkProblem('COST_SET', '', 1), '');
    assert.match(bulkProblem('STOCK_SET', '2.5', 1), /whole number/);
    assert.match(bulkProblem('ARCHIVE', '', 0), /Select products/);
    assert.deepEqual(bulkChange([1, 2], 'PRICE_PERCENT', '10', ''), { productIds: [1, 2], action: 'PRICE_PERCENT', value: 10 });
    assert.deepEqual(bulkChange([1], 'CATEGORY_SET', '', ''), { productIds: [1], action: 'CATEGORY_SET', categoryId: null });
    assert.deepEqual(bulkChange([1], 'ARCHIVE', 'x', ''), { productIds: [1], action: 'ARCHIVE' });
    assert.equal(bulkSummary('PRICE_PERCENT', '-5', 2, '', 'INR'), 'Lower the price by 5% on 2 products (variants too).');
    assert.equal(bulkSummary('CATEGORY_SET', '', 1, 'Tea', 'INR'), 'Move 1 product to Tea.');
  });
});

describe('import', () => {
  const report = (over: Partial<ImportReport>): ImportReport => ({ dryRun: true, committed: false, rows: 3, created: 1, updated: 1, unchanged: 1,
    variantRows: 0, errorRows: 0, warnings: [], results: [], ...over });
  it('accepts CSV and Excel files and summarises the check', () => {
    assert.equal(importFileProblem({ name: 'catalog.xlsx', size: 10 }), null);
    assert.match(importFileProblem({ name: 'catalog.xls', size: 10 }) ?? '', /\.xlsx or CSV/);
    assert.match(importFileProblem({ name: 'big.csv', size: 6 * 1024 * 1024 }) ?? '', /5 MB/);
    assert.equal(importHeadline(report({})), 'Ready: 1 new and 1 updated products, 1 unchanged.');
    assert.match(importHeadline(report({ errorRows: 2 })), /2 rows have problems/);
    assert.equal(importHeadline(report({ created: 0, updated: 0 })), 'Everything in the file already matches the catalog. Nothing to import.');
    assert.equal(importHeadline(report({ committed: true })), 'Imported: 1 new, 1 updated, 1 unchanged.');
    const rows = importRowsForReview(report({ results: [{ line: 2, action: 'CREATE', errors: [] }, { line: 5, action: 'ERROR', errors: ['x'] }] }));
    assert.equal(rows[0].line, 5);
  });
});

describe('categories', async () => {
  const { categoryProblem, categorySlug, moveCategory, moveTargets, selectableCategories } = await import('../src/ui/productCatalog.ts');
  const all = [
    { id: 1, name: 'Audio', slug: 'audio', shared: true, active: true },
    { id: 7, name: 'Tea & Coffee', slug: 'tea-coffee', active: true },
    { id: 8, name: 'Snacks', slug: 'snacks', active: false },
    { id: 9, name: 'Juice', slug: 'juice', active: true },
  ];
  it('makes web addresses and refuses duplicates like the server', () => {
    assert.equal(categorySlug(' Crème Brûlée & Co! '), 'creme-brulee-co');
    assert.equal(categoryProblem('tea & coffee', '', all), 'A category named Tea & Coffee already exists.');
    assert.equal(categoryProblem('AUDIO', '', all), 'A shared category named Audio already exists.');
    assert.match(categoryProblem('Snack bar', 'snacks', all), /already used by Snacks/);
    assert.equal(categoryProblem('Tea & Coffee', '', all, 7), '');
    assert.equal(categoryProblem('  ', '', all), 'Enter a category name.');
  });
  it('offers active categories, keeps a product\'s hidden one, and reorders only own categories', () => {
    assert.deepEqual(selectableCategories(all).map((c) => c.id), [1, 7, 9]);
    assert.deepEqual(selectableCategories(all, 8).map((c) => c.id), [1, 7, 8, 9]);
    assert.deepEqual(moveTargets(all, 7).map((c) => c.id), [1, 9]);
    assert.deepEqual(moveCategory(all, 9, -1), [7, 9, 8]);
    assert.deepEqual(moveCategory(all, 7, -1), [7, 8, 9]);
  });
});

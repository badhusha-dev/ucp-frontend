import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialSelection, MENU_GROUPS, MENU_ITEMS, menuAccessSummary, modulesToSave, offeredItems,
} from '../src/pages/menuAccessModel.ts';
import { OPERATIONS_GROUPS, OPERATIONS_ITEMS } from '../../shell-app/src/operationsMenu.ts';

test('the menu items match the shell Operations menu', () => {
  assert.deepEqual(MENU_ITEMS.map(({ path, label, group }) => ({ path, label, group })),
    OPERATIONS_ITEMS.map(({ path, label, group }) => ({ path, label, group })));
  assert.deepEqual([...MENU_GROUPS], [...OPERATIONS_GROUPS]);
});

test('only items the client allows are offered', () => {
  assert.equal(offeredItems(null).length, MENU_ITEMS.length);
  assert.deepEqual(offeredItems(['/pos', '/crm', '/unknown']).map((item) => item.path), ['/pos', '/crm']);
});

test('a member following the client starts with every offered item ticked', () => {
  const selection = initialSelection({ userId: 1, allowedModules: null, clientModules: ['/pos', '/stock'], effectiveModules: ['/pos', '/stock'] });
  assert.deepEqual(selection, ['/pos', '/stock']);
});

test('a member list drops items the client no longer allows', () => {
  const selection = initialSelection({ userId: 1, allowedModules: ['/pos', '/crm'], clientModules: ['/pos'], effectiveModules: ['/pos'] });
  assert.deepEqual(selection, ['/pos']);
});

test('saving sends null to follow the client, otherwise a sorted unique list', () => {
  assert.deepEqual(modulesToSave(true, ['/pos']), { modules: null });
  assert.deepEqual(modulesToSave(false, ['/stock', '/pos', '/pos']), { modules: ['/pos', '/stock'] });
  assert.deepEqual(modulesToSave(false, []), { modules: [] });
});

test('the row summary', () => {
  assert.equal(menuAccessSummary(null), 'Menu: follows client');
  assert.equal(menuAccessSummary(undefined), 'Menu: follows client');
  assert.equal(menuAccessSummary([]), 'Menu: no Operations items');
  assert.equal(menuAccessSummary(['/pos']), 'Menu: 1 item');
  assert.equal(menuAccessSummary(['/pos', '/crm']), 'Menu: 2 items');
});

// Per-member Operations menu access: which menu items exist and how a member's list relates to the client's list.
// Kept free of runtime imports so it runs under node --test. The item list mirrors shell-app/src/operationsMenu.ts
// (a test keeps the two in step).

export interface MenuItemOption { path: string; label: string; group: string }

export const MENU_GROUPS: readonly string[] = [
  'Orders', 'Catalog & pricing', 'Inventory & supply', 'Finance & customers', 'Insights & quality', 'Administration',
];

export const MENU_ITEMS: readonly MenuItemOption[] = [
  { path: '/pos', label: 'Point of Sale', group: 'Orders' },
  { path: '/orders/control', label: 'Order Management', group: 'Orders' },
  { path: '/orders/returns', label: 'Returns & Refunds', group: 'Orders' },
  { path: '/orders/admin', label: 'Admin Orders', group: 'Orders' },
  { path: '/cart/admin/abandoned', label: 'Abandoned Carts', group: 'Orders' },
  { path: '/products/manage', label: 'Catalog Management', group: 'Catalog & pricing' },
  { path: '/products/pricing', label: 'Pricing & Promotions', group: 'Catalog & pricing' },
  { path: '/inventory', label: 'Inventory & Procurement', group: 'Inventory & supply' },
  { path: '/stock', label: 'Stock', group: 'Inventory & supply' },
  { path: '/procurement', label: 'Suppliers & Procurement', group: 'Inventory & supply' },
  { path: '/accounting', label: 'Accounting', group: 'Finance & customers' },
  { path: '/crm', label: 'Advanced CRM', group: 'Finance & customers' },
  { path: '/analytics', label: 'Analytics', group: 'Insights & quality' },
  { path: '/admin/quality-center', label: 'Quality Center', group: 'Insights & quality' },
  { path: '/profile/admin', label: 'User Admin', group: 'Administration' },
];

/** What GET /api/tenant/team/members/{id}/modules returns. Null lists mean "no restriction at this level". */
export interface MemberModules { userId: number; allowedModules: string[] | null; clientModules: string[] | null; effectiveModules: string[] | null }

/** The items an administrator may offer this member: everything the client allows. */
export function offeredItems(clientModules: string[] | null): MenuItemOption[] {
  return MENU_ITEMS.filter((item) => clientModules == null || clientModules.includes(item.path));
}

/** The ticked boxes when the dialog opens: the member's own list, or every offered item when they follow the client. */
export function initialSelection(access: MemberModules): string[] {
  const offered = offeredItems(access.clientModules).map((item) => item.path);
  return access.allowedModules == null ? offered : access.allowedModules.filter((path) => offered.includes(path));
}

/** The PUT body: null when the member should follow the client again, otherwise the sorted list. */
export function modulesToSave(followClient: boolean, selected: string[]): { modules: string[] | null } {
  return { modules: followClient ? null : [...new Set(selected)].sort() };
}

/** A short label for the member row. */
export function menuAccessSummary(allowedModules: string[] | null | undefined): string {
  if (allowedModules == null) return 'Menu: follows client';
  if (allowedModules.length === 0) return 'Menu: no Operations items';
  return `Menu: ${allowedModules.length} item${allowedModules.length === 1 ? '' : 's'}`;
}

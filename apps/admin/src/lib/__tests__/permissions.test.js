import { describe, expect, it } from 'vitest';
import { filterNav, NAV } from '@/components/layout/navigation';
import { can, safeNextPath } from '../permissions';

describe('can', () => {
  it('checks the permission list (deny by default)', () => {
    expect(can({ permissions: ['pos.sell'] }, 'pos.sell')).toBe(true);
    expect(can({ permissions: ['pos.sell'] }, 'order.refund')).toBe(false);
    expect(can(null, 'pos.sell')).toBe(false);
  });
});

describe('filterNav', () => {
  it('shows only permitted items and drops empty sections', () => {
    const cashier = (k) => ['pos.sell', 'order.view', 'product.view'].includes(k);
    const sections = filterNav(NAV, cashier);
    expect(sections.map((s) => s.section)).toEqual(['nav.sections.sales', 'nav.sections.catalog']);
    expect(sections.flatMap((s) => s.items.map((i) => i.path))).toEqual([
      '/pos',
      '/orders',
      '/products',
    ]);
    expect(filterNav(NAV, () => false)).toEqual([]);
  });

  it('every nav item is gated by a real permission', async () => {
    const { isPermission } = await import('@supershop/shared');
    for (const item of NAV.flatMap((s) => s.items)) {
      const keys = [item.permission].flat(); // a list = any of them
      expect(keys.length).toBeGreaterThan(0);
      keys.forEach((key) => expect(isPermission(key)).toBe(true));
    }
  });

  it('shows items needing any of several permissions', () => {
    const items = (perms) =>
      filterNav(NAV, (k) => perms.includes(k)).flatMap((s) => s.items.map((i) => i.path));
    expect(items(['purchase.manage'])).toContain('/purchase-orders');
    expect(items(['purchase.view'])).toContain('/purchase-orders');
    expect(items(['product.view'])).not.toContain('/purchase-orders');
    expect(items(['tracking.manage'])).toContain('/settings');
  });

  it('keeps catalogue and content in the requested business order', () => {
    const section = (key) =>
      NAV.find((entry) => entry.section === key).items.map((item) => item.path);
    expect(section('nav.sections.catalog')).toEqual([
      '/products',
      '/inventory',
      '/categories',
      '/brands',
      '/purchase-orders',
      '/suppliers',
    ]);
    expect(section('nav.sections.content')).toEqual(['/pages', '/appearance', '/media']);
    expect(NAV.flatMap((entry) => entry.items).some((item) => item.path === '/tracking')).toBe(
      false,
    );
  });
});

describe('safeNextPath (open-redirect guard)', () => {
  it.each([
    ['/orders?page=2', '/orders?page=2'],
    ['//evil.com', '/'],
    ['https://evil.com', '/'],
    ['/\\evil.com', '/'],
    ['javascript:alert(1)', '/'],
    [null, '/'],
  ])('%s → %s', (input, expected) => expect(safeNextPath(input)).toBe(expected));
});

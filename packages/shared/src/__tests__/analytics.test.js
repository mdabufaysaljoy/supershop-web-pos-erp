import { describe, expect, it } from 'vitest';
import {
  ANALYTICS,
  calculateDeltaPercent,
  createAnalyticsSchemas,
  resolveAnalyticsPeriod,
} from '../index.js';

describe('Analytics Shared Contracts (P8.1)', () => {
  it('exports valid range and dimension constants', () => {
    expect(ANALYTICS.RANGES).toEqual(['today', '7d', '30d', '90d', 'year', 'custom']);
    expect(ANALYTICS.DIMENSIONS).toEqual([
      'staff',
      'product',
      'category',
      'brand',
      'branch',
      'channel',
    ]);
  });

  it('validates query schema with defaults and valid ranges', () => {
    const { dashboardQuery, performanceQuery } = createAnalyticsSchemas();

    const empty = dashboardQuery.parse({});
    expect(empty.range).toBe('7d');
    expect(empty.branchId).toBeUndefined();

    const withBranch = dashboardQuery.parse({ range: '30d', branchId: 'br-123' });
    expect(withBranch.range).toBe('30d');
    expect(withBranch.branchId).toBe('br-123');

    expect(() => dashboardQuery.parse({ range: 'invalid' })).toThrow();

    // Performance query defaults
    const perfDefault = performanceQuery.parse({});
    expect(perfDefault.dimension).toBe('product');
    expect(perfDefault.range).toBe('7d');
    expect(perfDefault.sortBy).toBe('revenue');
    expect(perfDefault.sortDir).toBe('desc');
    expect(perfDefault.limit).toBe(50);

    // Performance query custom
    const perfCustom = performanceQuery.parse({
      dimension: 'staff',
      range: '30d',
      branchId: 'b1',
      limit: 10,
      sortBy: 'orders',
      sortDir: 'asc',
    });
    expect(perfCustom.dimension).toBe('staff');
    expect(perfCustom.sortBy).toBe('orders');
    expect(perfCustom.sortDir).toBe('asc');
    expect(perfCustom.limit).toBe(10);

    expect(() => performanceQuery.parse({ dimension: 'unknown' })).toThrow();
  });

  it('resolves date periods correctly for different ranges', () => {
    const fixedNow = new Date('2026-10-18T12:00:00.000Z');

    // 7d
    const p7d = resolveAnalyticsPeriod({ range: '7d', now: fixedNow });
    expect(p7d.groupBy).toBe('day');
    expect(p7d.end.toISOString()).toBe('2026-10-18T12:00:00.000Z');
    expect(p7d.start.toISOString()).toBe('2026-10-11T00:00:00.000Z');
    expect(p7d.previousEnd.getTime()).toBe(p7d.start.getTime() - 1);

    // today
    const pToday = resolveAnalyticsPeriod({ range: 'today', now: fixedNow });
    expect(pToday.groupBy).toBe('hour');
    expect(pToday.start.getUTCHours()).toBe(0);

    // year
    const pYear = resolveAnalyticsPeriod({ range: 'year', now: fixedNow });
    expect(pYear.groupBy).toBe('month');

    const custom = resolveAnalyticsPeriod({
      range: 'custom',
      from: '2026-09-01',
      to: '2026-10-18',
      now: fixedNow,
    });
    expect(custom.start.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(custom.end.toISOString()).toBe('2026-10-18T23:59:59.999Z');
    expect(custom.groupBy).toBe('day');
    expect(custom.previousEnd.getTime()).toBe(custom.start.getTime() - 1);
  });

  it('requires a valid bounded custom date period', () => {
    const { dashboardQuery, performanceQuery, returnsReportQuery } = createAnalyticsSchemas();
    const custom = { range: 'custom', from: '2026-10-01', to: '2026-10-18' };
    expect(dashboardQuery.parse(custom)).toMatchObject(custom);
    expect(performanceQuery.parse(custom)).toMatchObject(custom);
    expect(returnsReportQuery.parse(custom)).toMatchObject(custom);
    expect(() => dashboardQuery.parse({ range: 'custom' })).toThrow();
    expect(() => dashboardQuery.parse({ ...custom, to: '2026-09-30' })).toThrow();
    expect(() => dashboardQuery.parse({ ...custom, from: '2026-02-30' })).toThrow();
  });

  it('calculates delta percent with edge cases', () => {
    expect(calculateDeltaPercent(120, 100)).toBe(20);
    expect(calculateDeltaPercent(80, 100)).toBe(-20);
    expect(calculateDeltaPercent(50, 0)).toBe(100);
    expect(calculateDeltaPercent(0, 0)).toBe(0);
    expect(calculateDeltaPercent(105.6, 100)).toBe(5.6);
  });

  it('validates returnsReportQuery schema with defaults and valid parameters', () => {
    const { returnsReportQuery } = createAnalyticsSchemas();

    const empty = returnsReportQuery.parse({});
    expect(empty.dimension).toBe('all');
    expect(empty.range).toBe('7d');
    expect(empty.channel).toBe('all');
    expect(empty.limit).toBe(50);
    expect(empty.sortBy).toBe('refundAmount');
    expect(empty.sortDir).toBe('desc');

    const custom = returnsReportQuery.parse({
      dimension: 'product',
      range: '30d',
      channel: 'online',
      branchId: 'b-99',
      sortBy: 'returnedUnits',
      sortDir: 'asc',
      limit: 25,
    });
    expect(custom.dimension).toBe('product');
    expect(custom.range).toBe('30d');
    expect(custom.channel).toBe('online');
    expect(custom.branchId).toBe('b-99');
    expect(custom.sortBy).toBe('returnedUnits');
    expect(custom.sortDir).toBe('asc');
    expect(custom.limit).toBe(25);

    expect(() => returnsReportQuery.parse({ dimension: 'nonexistent' })).toThrow();
  });
});

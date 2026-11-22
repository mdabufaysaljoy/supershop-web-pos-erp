import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BACKGROUND_GROUPS,
  cancelBackgroundTask,
  inspectBackgroundTasks,
  resetBackgroundTasks,
  safeTaskId,
  scheduleBackgroundTask,
} from '../background.js';

afterEach(() => resetBackgroundTasks());

describe('process-local background tasks', () => {
  it('runs work, retries transient failures and deduplicates active ids', async () => {
    const run = vi.fn(async () => {
      if (run.mock.calls.length === 1) throw new Error('transient');
      return 'done';
    });
    const first = await scheduleBackgroundTask({
      group: BACKGROUND_GROUPS.TRANSLATION,
      name: 'entity',
      id: 'entity:1',
      attempts: 2,
      backoffMs: 1,
      run,
    });
    const duplicate = await scheduleBackgroundTask({
      group: BACKGROUND_GROUPS.TRANSLATION,
      name: 'entity',
      id: 'entity:1',
      run,
    });
    expect(duplicate.id).toBe(first.id);

    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    expect(inspectBackgroundTasks(BACKGROUND_GROUPS.TRANSLATION).counts.completed).toBe(1);
  });

  it('can cancel delayed work and sanitizes task identifiers', async () => {
    const run = vi.fn();
    const task = await scheduleBackgroundTask({
      group: BACKGROUND_GROUPS.CAMPAIGNS,
      name: 'dispatch',
      id: 'campaign:1',
      delay: 60_000,
      run,
    });
    expect(task.id).toBe('campaign-1');
    expect(cancelBackgroundTask(task.id)).toBe(true);
    expect(inspectBackgroundTasks(BACKGROUND_GROUPS.CAMPAIGNS).counts.delayed).toBe(0);
    expect(run).not.toHaveBeenCalled();
    expect(safeTaskId('x'.repeat(300))).toHaveLength(120);
  });
});

import { randomUUID } from 'node:crypto';
import { logger } from './logger.js';

/**
 * Lightweight process-local background execution. Durable business state remains in MongoDB;
 * these records only keep short-lived execution state for observability and retry while the API
 * process is alive. Processors must therefore remain idempotent.
 */
const tasks = new Map();
const active = new Set();
const MAX_TIMER_MS = 2_147_000_000;
const COMPLETED_TTL_MS = 60 * 60 * 1000;

export const BACKGROUND_GROUPS = Object.freeze({
  EMAIL: 'email',
  SMS: 'sms',
  TRACKING: 'tracking',
  EXPORTS: 'exports',
  IMPORTS: 'imports',
  TRANSLATION: 'translation',
  CAMPAIGNS: 'campaigns',
});

export const safeTaskId = (id) =>
  String(id)
    .replace(/[^\w.@+-]+/g, '-')
    .slice(0, 120);

const publicTask = (task) => ({
  id: task.id,
  name: task.name,
  status: task.status,
  attempts: task.attemptsMade,
  reason: task.error?.message ?? null,
  failedAt: task.failedAt?.toISOString() ?? null,
});

function arm(task, delay) {
  task.status = delay > 0 ? 'delayed' : 'waiting';
  task.dueAt = Date.now() + delay;
  const wait = Math.min(delay, MAX_TIMER_MS);
  task.timer = setTimeout(() => {
    const remaining = task.dueAt - Date.now();
    if (remaining > 0) arm(task, remaining);
    else void execute(task);
  }, wait);
  task.timer.unref?.();
}

async function execute(task) {
  task.timer = undefined;
  task.status = 'active';
  task.attemptsMade += 1;
  const promise = Promise.resolve().then(() =>
    task.run({ id: task.id, name: task.name, attemptsMade: task.attemptsMade - 1 }),
  );
  active.add(promise);
  try {
    await promise;
    task.status = 'completed';
    task.error = null;
    task.finishedAt = new Date();
    const cleanup = setTimeout(() => tasks.delete(task.id), COMPLETED_TTL_MS);
    cleanup.unref?.();
  } catch (err) {
    task.error = err;
    if (task.attemptsMade < task.maxAttempts) {
      arm(task, task.backoffMs * 2 ** (task.attemptsMade - 1));
    } else {
      task.status = 'failed';
      task.failedAt = new Date();
      logger.warn(
        {
          group: task.group,
          taskId: task.id,
          task: task.name,
          attempt: task.attemptsMade,
          err: { message: err.message },
        },
        'background task failed',
      );
    }
  } finally {
    active.delete(promise);
  }
}

/** Schedule idempotent background work without an external queue service. */
export function scheduleBackgroundTask({
  group,
  name,
  id,
  delay = 0,
  attempts = 3,
  backoffMs = 1_000,
  run,
}) {
  if (!Object.values(BACKGROUND_GROUPS).includes(group)) {
    throw new Error(`Unknown background group "${group}"`);
  }
  const taskId = safeTaskId(id ?? `${group}-${name}-${randomUUID()}`);
  const existing = tasks.get(taskId);
  if (existing && existing.status !== 'failed') return Promise.resolve(publicTask(existing));
  const task = {
    id: taskId,
    group,
    name,
    run,
    maxAttempts: Math.max(1, attempts),
    backoffMs: Math.max(1, backoffMs),
    attemptsMade: 0,
    status: 'waiting',
    error: null,
    failedAt: null,
    timer: undefined,
    dueAt: Date.now(),
  };
  tasks.set(taskId, task);
  arm(task, Math.max(0, delay));
  return Promise.resolve(publicTask(task));
}

export function cancelBackgroundTask(id) {
  const task = tasks.get(safeTaskId(id));
  if (!task || task.status === 'active') return false;
  clearTimeout(task.timer);
  tasks.delete(task.id);
  return true;
}

export function inspectBackgroundTasks(group, { failedLimit = 20 } = {}) {
  const selected = [...tasks.values()].filter((task) => task.group === group);
  const counts = { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 };
  for (const task of selected) counts[task.status] += 1;
  return {
    counts,
    failed: selected
      .filter((task) => task.status === 'failed')
      .sort((a, b) => b.failedAt - a.failedAt)
      .slice(0, failedLimit)
      .map(publicTask),
  };
}

export function retryBackgroundTask(group, id) {
  const task = tasks.get(safeTaskId(id));
  if (!task || task.group !== group || task.status !== 'failed') return false;
  task.attemptsMade = 0;
  task.failedAt = null;
  task.error = null;
  arm(task, 0);
  return true;
}

export function retryAllBackgroundTasks(group) {
  let retried = 0;
  for (const task of tasks.values()) {
    if (task.group === group && task.status === 'failed' && retryBackgroundTask(group, task.id)) {
      retried += 1;
    }
  }
  return retried;
}

export async function closeBackgroundTasks() {
  for (const task of tasks.values()) clearTimeout(task.timer);
  await Promise.allSettled([...active]);
  tasks.clear();
}

/** Test-only reset; production shutdown uses closeBackgroundTasks(). */
export const resetBackgroundTasks = closeBackgroundTasks;

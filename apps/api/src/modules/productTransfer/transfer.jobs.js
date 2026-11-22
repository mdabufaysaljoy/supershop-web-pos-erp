import { BACKGROUND_GROUPS, scheduleBackgroundTask } from '../../core/background.js';
import * as repo from './transfer.repo.js';
import { processTransferJob, setTransferRunner } from './transfer.service.js';

const STALE_MS = 30 * 60 * 1000;

/**
 * Wires product import/export jobs to the process-local background executor.
 * Imports run one at a time (they write many products); no automatic retry — a job is claimed
 * once and its report says exactly what was written.
 */
export async function startTransferProcessing() {
  setTransferRunner((jobId, type) =>
    scheduleBackgroundTask({
      group: type === 'import' ? BACKGROUND_GROUPS.IMPORTS : BACKGROUND_GROUPS.EXPORTS,
      name: 'products',
      id: `transfer-${jobId}`,
      attempts: 1,
      run: () => processTransferJob(jobId),
    }),
  );
  // Jobs interrupted by a crash/restart long ago are reported as failed, not left "running".
  await repo.failStale(new Date(Date.now() - STALE_MS));
}

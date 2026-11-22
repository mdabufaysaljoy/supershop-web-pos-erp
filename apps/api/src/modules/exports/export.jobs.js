import { BACKGROUND_GROUPS, scheduleBackgroundTask } from '../../core/background.js';
import * as repo from './export.repo.js';
import { processExportJob, setExportRunner } from './export.service.js';

const STALE_MS = 30 * 60 * 1000;

/**
 * Wires export jobs to the process-local background executor.
 */
export async function startExportProcessing() {
  setExportRunner((jobId) =>
    scheduleBackgroundTask({
      group: BACKGROUND_GROUPS.EXPORTS,
      name: 'universal-export',
      id: `export-${jobId}`,
      attempts: 1,
      run: () => processExportJob(jobId),
    }),
  );

  // Mark stale jobs interrupted by past server crashes
  await repo.failStaleJobs(new Date(Date.now() - STALE_MS));
}

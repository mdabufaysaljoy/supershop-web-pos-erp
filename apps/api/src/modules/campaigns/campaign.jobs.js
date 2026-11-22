import {
  BACKGROUND_GROUPS,
  cancelBackgroundTask,
  safeTaskId,
  scheduleBackgroundTask,
} from '../../core/background.js';
import { logger } from '../../core/logger.js';
import * as repo from './campaign.repo.js';

let runner = null;
let customDispatcher = null;
let customCanceler = null;

export function setCampaignRunner(fn) {
  runner = fn;
}

export function setCampaignDispatcher(fn) {
  customDispatcher = fn;
}

export function setCampaignCanceler(fn) {
  customCanceler = fn;
}

/**
 * Enqueue a campaign dispatch job (immediate or delayed for scheduled campaigns).
 * @param {string} campaignId
 * @param {{ delay?: number, jobId?: string }} [opts]
 */
export async function queueCampaignDispatch(campaignId, { delay = 0, jobId } = {}) {
  if (customDispatcher) {
    return customDispatcher(campaignId, { delay, jobId });
  }

  const resolvedJobId = safeTaskId(jobId ?? `campaign-${campaignId}`);
  return scheduleBackgroundTask({
    group: BACKGROUND_GROUPS.CAMPAIGNS,
    name: 'dispatch',
    id: resolvedJobId,
    delay: Math.max(0, delay),
    attempts: 3,
    run: async () => {
      if (runner) return runner(campaignId);
      const { executeCampaignDispatch } = await import('./campaign.service.js');
      return executeCampaignDispatch(campaignId);
    },
  }).catch((err) => {
    logger.error(
      { err: { message: err.message }, campaignId },
      'campaign dispatch could not be scheduled',
    );
    throw err;
  });
}

/**
 * Cancel a scheduled campaign task.
 * @param {string} jobId
 */
export async function cancelCampaignJob(jobId) {
  if (!jobId) return false;
  if (customCanceler) {
    return customCanceler(jobId);
  }

  return cancelBackgroundTask(jobId);
}

let started = false;

/**
 * Restores scheduled campaigns from MongoDB after an API restart.
 */
export async function startCampaignScheduler() {
  if (started) return;
  started = true;
  for (const campaign of await repo.findScheduledCampaigns()) {
    const id = String(campaign._id);
    const jobId = campaign.jobId ?? `campaign-${id}-${campaign.scheduledAt.getTime()}`;
    await queueCampaignDispatch(id, {
      delay: Math.max(0, campaign.scheduledAt.getTime() - Date.now()),
      jobId,
    });
  }
}

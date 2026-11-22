import { BACKGROUND_GROUPS, scheduleBackgroundTask } from '../../core/background.js';
import { logger } from '../../core/logger.js';
import { sendNotification } from './notification.service.js';

/**
 * Messages run outside the request lifecycle with bounded retries. An order never waits for a mail
 * server, and processors remain idempotent because process-local work can be retried.
 */
export function queueNotification(input) {
  return scheduleBackgroundTask({
    group: input.channel === 'sms' ? BACKGROUND_GROUPS.SMS : BACKGROUND_GROUPS.EMAIL,
    name: input.event,
    id: `${input.event}.${input.channel}.${input.dedupe ?? input.to}`,
    attempts: 5,
    backoffMs: 2_000,
    run: () => sendNotification(input),
  }).catch((err) => {
    logger.error(
      { err: { message: err.message }, event: input.event, channel: input.channel },
      'notification could not be scheduled',
    );
  });
}

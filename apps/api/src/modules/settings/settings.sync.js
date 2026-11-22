import { logger } from '../../core/logger.js';
import { loadSettings, setChangePublisher } from './settings.service.js';

/**
 * Keeps every API process's settings cache fresh:
 * Each process updates its own cache immediately after writes and periodically reloads MongoDB so
 * separate API processes converge without an external pub/sub service.
 * Started from server.js after the DB connects; not used in tests.
 */
const RELOAD_INTERVAL_MS = 60_000;
let timer;

async function reload(reason) {
  try {
    await loadSettings();
  } catch (err) {
    logger.error(
      { err: { message: err.message }, reason },
      'settings reload failed (keeping last values)',
    );
  }
}

export async function startSettingsSync() {
  if (timer) return;
  setChangePublisher(async () => {});
  timer = setInterval(() => void reload('interval'), RELOAD_INTERVAL_MS);
  timer.unref();
}

export async function stopSettingsSync() {
  clearInterval(timer);
  timer = undefined;
}

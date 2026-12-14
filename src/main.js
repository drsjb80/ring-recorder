'use strict';

// Entry point: connects to Ring, listens for doorbell and motion
// notifications, and records a clip for each. The logic lives in the other
// modules (which are unit-tested); this file only wires them together.

const fs = require('node:fs/promises');
const { loadConfig } = require('./config');
const { readToken, writeToken } = require('./token-store');
const { createRecorder } = require('./recorder');
const { deleteOldClips } = require('./cleanup');

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // hourly

const logger = {
  info: (message) => console.log(message),
  error: (message) => console.error(message),
};

async function runCleanup(config) {
  try {
    const deleted = await deleteOldClips(config.recordingsDir, config.retentionDays);
    if (deleted.length > 0) {
      logger.info(`Cleanup: deleted ${deleted.length} old clip(s)`);
    }
  } catch (error) {
    logger.error(`Cleanup failed: ${error.message}`);
  }
}

function watchCamera(camera, recorder, config) {
  // One line per push, so a missed recording can be told apart from a push
  // that never arrived.
  camera.onNewNotification.subscribe((notification) => {
    logger.info(`${camera.name}: push received (${notification.android_config?.category ?? 'unknown category'})`);
  });
  camera.onDoorbellPressed.subscribe(() => recorder.record(camera, 'ding'));
  if (config.recordMotion) {
    camera.onMotionStarted.subscribe(() => recorder.record(camera, 'motion'));
  }
  logger.info(`Watching ${camera.name}${config.recordMotion ? ' (dings and motion)' : ' (dings only)'}`);
}

async function main() {
  const config = loadConfig(process.env);
  await fs.mkdir(config.recordingsDir, { recursive: true, mode: 0o750 });

  if (config.ringDebug && !process.env.DEBUG) {
    // ring-client-api logs through the "debug" package, which prints only
    // namespaces listed in DEBUG. It reads DEBUG once, when first loaded,
    // so this must happen before the import below.
    process.env.DEBUG = 'ring';
  }

  // ring-client-api is an ES module, so it has to be loaded with import().
  const { RingApi } = await import('ring-client-api');
  const ringApi = new RingApi({
    refreshToken: await readToken(config.tokenFile),
    ffmpegPath: config.ffmpegPath,
    debug: config.ringDebug,
  });

  // Ring hands out a new refresh token from time to time and the old one
  // stops working, so the new one must be saved or the next restart fails.
  ringApi.onRefreshTokenUpdated.subscribe(({ newRefreshToken }) => {
    writeToken(config.tokenFile, newRefreshToken)
      .then(() => logger.info('Saved updated refresh token'))
      .catch((error) => logger.error(`Could not save refresh token: ${error.message}`));
  });

  const cameras = await ringApi.getCameras();
  if (cameras.length === 0) {
    throw new Error('No Ring cameras or doorbells found on this account');
  }

  const recorder = createRecorder({
    recordingsDir: config.recordingsDir,
    clipSeconds: config.clipSeconds,
    logger,
  });
  for (const camera of cameras) {
    watchCamera(camera, recorder, config);
  }

  await runCleanup(config);
  const cleanupTimer = setInterval(() => runCleanup(config), CLEANUP_INTERVAL_MS);

  const shutdown = () => {
    logger.info('Shutting down');
    clearInterval(cleanupTimer);
    ringApi.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  logger.error(`Fatal: ${error.message}`);
  process.exit(1);
});

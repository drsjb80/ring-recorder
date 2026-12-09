'use strict';

const { buildClipPath } = require('./clip-path');

// Extra time allowed beyond the clip length for the stream to connect and
// ffmpeg to finish before we give up waiting on it.
const STARTUP_GRACE_SECONDS = 60;

function withTimeout(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Recording timed out')), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns an object with one method, record(camera, reason).
//
// A doorbell press usually also triggers motion, so two events for the same
// camera often arrive within a second. Only one live stream per camera is
// useful (and Ring may refuse a second), so later events are skipped while a
// recording is in progress. Node runs this on a single thread, and the busy
// check and the add() happen with no await between them, so two events can
// never both pass the check.
function createRecorder({ recordingsDir, clipSeconds, logger, now = () => new Date() }) {
  const busyCameraIds = new Set();
  const timeoutMs = (clipSeconds + STARTUP_GRACE_SECONDS) * 1000;

  async function record(camera, reason) {
    if (busyCameraIds.has(camera.id)) {
      logger.info(`${camera.name}: ${reason} ignored, already recording`);
      return { status: 'skipped' };
    }
    busyCameraIds.add(camera.id);

    // Everything after add() is inside try so the finally always frees the
    // camera, even if building the path throws.
    try {
      const clipPath = buildClipPath(recordingsDir, camera.name, reason, now());
      logger.info(`${camera.name}: ${reason}, recording to ${clipPath}`);
      await withTimeout(camera.recordToFile(clipPath, clipSeconds), timeoutMs);
      logger.info(`${camera.name}: saved ${clipPath}`);
      return { status: 'recorded', clipPath };
    } catch (error) {
      logger.error(`${camera.name}: recording failed: ${error.message}`);
      return { status: 'failed', error };
    } finally {
      busyCameraIds.delete(camera.id);
    }
  }

  return { record };
}

module.exports = { createRecorder, STARTUP_GRACE_SECONDS };

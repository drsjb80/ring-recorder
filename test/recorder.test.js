'use strict';

const { createRecorder, STARTUP_GRACE_SECONDS } = require('../src/recorder');

const DATE = new Date('2026-12-09T14:03:27Z');

function makeLogger() {
  return { info: jest.fn(), error: jest.fn() };
}

// A fake camera whose recordToFile stays pending until we resolve or reject it.
function makeCamera(id = 1, name = 'Front Door') {
  const pending = [];
  return {
    id,
    name,
    pending,
    recordToFile: jest.fn(
      () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    ),
  };
}

function makeRecorder(logger = makeLogger()) {
  return createRecorder({ recordingsDir: '/rec', clipSeconds: 30, logger, now: () => DATE });
}

describe('createRecorder', () => {
  test('records a clip to the expected path and length', async () => {
    const camera = makeCamera();
    const recording = makeRecorder().record(camera, 'ding');
    camera.pending[0].resolve();

    await expect(recording).resolves.toEqual({
      status: 'recorded',
      clipPath: '/rec/2026-12-09_14-03-27_Front_Door_ding.mp4',
    });
    expect(camera.recordToFile).toHaveBeenCalledWith(
      '/rec/2026-12-09_14-03-27_Front_Door_ding.mp4',
      30,
    );
  });

  test('skips a second event for the same camera while recording', async () => {
    const camera = makeCamera();
    const recorder = makeRecorder();
    const first = recorder.record(camera, 'ding');
    const second = await recorder.record(camera, 'motion');

    expect(second).toEqual({ status: 'skipped' });
    expect(camera.recordToFile).toHaveBeenCalledTimes(1);

    camera.pending[0].resolve();
    await first;
  });

  test('records different cameras at the same time', async () => {
    const front = makeCamera(1, 'Front');
    const back = makeCamera(2, 'Back');
    const recorder = makeRecorder();
    const a = recorder.record(front, 'ding');
    const b = recorder.record(back, 'motion');
    front.pending[0].resolve();
    back.pending[0].resolve();

    expect((await a).status).toBe('recorded');
    expect((await b).status).toBe('recorded');
  });

  test('frees the camera after a recording finishes', async () => {
    const camera = makeCamera();
    const recorder = makeRecorder();
    const first = recorder.record(camera, 'ding');
    camera.pending[0].resolve();
    await first;

    const second = recorder.record(camera, 'motion');
    camera.pending[1].resolve();
    expect((await second).status).toBe('recorded');
  });

  test('reports a failure, logs it, and frees the camera', async () => {
    const logger = makeLogger();
    const camera = makeCamera();
    const recorder = makeRecorder(logger);
    const first = recorder.record(camera, 'ding');
    camera.pending[0].reject(new Error('stream refused'));

    const result = await first;
    expect(result.status).toBe('failed');
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('stream refused'));

    const retry = recorder.record(camera, 'ding');
    camera.pending[1].resolve();
    expect((await retry).status).toBe('recorded');
  });

  test('frees the camera when the reason is invalid', async () => {
    const camera = makeCamera();
    const recorder = makeRecorder();
    expect((await recorder.record(camera, 'bogus')).status).toBe('failed');

    const next = recorder.record(camera, 'ding');
    camera.pending[0].resolve();
    expect((await next).status).toBe('recorded');
  });

  describe('when recordToFile never finishes', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('times out and frees the camera', async () => {
      const camera = makeCamera();
      const recorder = makeRecorder();
      const stuck = recorder.record(camera, 'ding');

      await jest.advanceTimersByTimeAsync((30 + STARTUP_GRACE_SECONDS) * 1000);
      const result = await stuck;
      expect(result.status).toBe('failed');
      expect(result.error.message).toMatch(/timed out/);

      recorder.record(camera, 'ding');
      expect(camera.recordToFile).toHaveBeenCalledTimes(2);
    });
  });
});

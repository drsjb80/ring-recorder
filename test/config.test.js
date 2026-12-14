'use strict';

const { loadConfig } = require('../src/config');

describe('loadConfig', () => {
  test('uses defaults when nothing is set', () => {
    const config = loadConfig({});
    expect(config).toEqual({
      recordingsDir: '/var/lib/ring-recorder/recordings',
      tokenFile: '/var/lib/ring-recorder/refresh-token',
      ffmpegPath: '/usr/bin/ffmpeg',
      clipSeconds: 30,
      retentionDays: 14,
      recordMotion: true,
      ringDebug: false,
    });
  });

  test('reads values from the environment', () => {
    const config = loadConfig({
      RECORDINGS_DIR: '/data/clips',
      CLIP_SECONDS: '60',
      RETENTION_DAYS: '7',
      RECORD_MOTION: 'FALSE',
      RING_DEBUG: 'true',
    });
    expect(config.recordingsDir).toBe('/data/clips');
    expect(config.clipSeconds).toBe(60);
    expect(config.retentionDays).toBe(7);
    expect(config.recordMotion).toBe(false);
    expect(config.ringDebug).toBe(true);
  });

  test('returns a frozen object', () => {
    expect(Object.isFrozen(loadConfig({}))).toBe(true);
  });

  test.each(['30abc', '1e3', '-5', '', '3.5'])('rejects non-integer CLIP_SECONDS "%s"', (value) => {
    expect(() => loadConfig({ CLIP_SECONDS: value })).toThrow(/whole number/);
  });

  test.each(['4', '301'])('rejects out-of-range CLIP_SECONDS %s', (value) => {
    expect(() => loadConfig({ CLIP_SECONDS: value })).toThrow(/between 5 and 300/);
  });

  test('rejects a relative recordings path', () => {
    expect(() => loadConfig({ RECORDINGS_DIR: 'clips' })).toThrow(/absolute/);
  });

  test('normalizes paths', () => {
    expect(loadConfig({ RECORDINGS_DIR: '/data/./x/../clips' }).recordingsDir).toBe('/data/clips');
  });

  test('rejects a bad boolean', () => {
    expect(() => loadConfig({ RECORD_MOTION: 'yes' })).toThrow(/"true" or "false"/);
  });
});

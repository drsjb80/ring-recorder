'use strict';

const path = require('node:path');

// Defaults match the systemd unit in deploy/, which gives the service
// /var/lib/ring-recorder as its state directory.
const DEFAULTS = Object.freeze({
  RECORDINGS_DIR: '/var/lib/ring-recorder/recordings',
  TOKEN_FILE: '/var/lib/ring-recorder/refresh-token',
  CLIP_SECONDS: '30',
  RETENTION_DAYS: '14',
  RECORD_MOTION: 'true',
  FFMPEG_PATH: '/usr/bin/ffmpeg',
  RING_DEBUG: 'false',
});

function readInteger(env, name, min, max) {
  const raw = env[name] ?? DEFAULTS[name];
  // Reject things like "30abc" or "1e3" that parseInt would quietly accept.
  if (!/^\d+$/.test(raw)) {
    throw new Error(`${name} must be a whole number, got "${raw}"`);
  }
  const value = Number(raw);
  if (value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}, got ${value}`);
  }
  return value;
}

function readBoolean(env, name) {
  const raw = (env[name] ?? DEFAULTS[name]).toLowerCase();
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  throw new Error(`${name} must be "true" or "false", got "${raw}"`);
}

function readAbsolutePath(env, name) {
  const raw = env[name] ?? DEFAULTS[name];
  // Relative paths would depend on the working directory, which is fragile
  // under systemd, so insist on absolute ones.
  if (!path.isAbsolute(raw)) {
    throw new Error(`${name} must be an absolute path, got "${raw}"`);
  }
  return path.normalize(raw);
}

function loadConfig(env) {
  return Object.freeze({
    recordingsDir: readAbsolutePath(env, 'RECORDINGS_DIR'),
    tokenFile: readAbsolutePath(env, 'TOKEN_FILE'),
    ffmpegPath: readAbsolutePath(env, 'FFMPEG_PATH'),
    clipSeconds: readInteger(env, 'CLIP_SECONDS', 5, 300),
    retentionDays: readInteger(env, 'RETENTION_DAYS', 1, 3650),
    recordMotion: readBoolean(env, 'RECORD_MOTION'),
    ringDebug: readBoolean(env, 'RING_DEBUG'),
  });
}

module.exports = { loadConfig, DEFAULTS };

'use strict';

const path = require('node:path');

const ALLOWED_REASONS = new Set(['ding', 'motion']);

// Camera names come from the Ring account, so treat them as untrusted:
// keep only plain characters so a name like "../../etc" or "-y" cannot
// escape the recordings folder or be read by ffmpeg as an option.
function safeCameraName(name) {
  const cleaned = String(name ?? '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);
  return cleaned || 'camera';
}

// 2026-12-09T14:03:27.512Z -> 2026-12-09_14-03-27 (UTC, sorts correctly).
function formatTimestamp(date) {
  return date.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

function buildClipPath(recordingsDir, cameraName, reason, date) {
  if (!ALLOWED_REASONS.has(reason)) {
    throw new Error(`Unknown recording reason: ${reason}`);
  }
  const fileName = `${formatTimestamp(date)}_${safeCameraName(cameraName)}_${reason}.mp4`;
  return path.join(recordingsDir, fileName);
}

module.exports = { buildClipPath, safeCameraName, formatTimestamp };

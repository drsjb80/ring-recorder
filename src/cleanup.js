'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Deletes .mp4 clips older than retentionDays and returns their paths.
// Only regular files directly inside recordingsDir are touched: symlinks
// and subfolders are skipped, so a stray link cannot make this delete
// something outside the folder.
async function deleteOldClips(recordingsDir, retentionDays, now = new Date()) {
  const cutoff = now.getTime() - retentionDays * MS_PER_DAY;
  const entries = await fs.readdir(recordingsDir, { withFileTypes: true });
  const deleted = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.mp4')) {
      continue;
    }
    const filePath = path.join(recordingsDir, entry.name);
    const stats = await fs.lstat(filePath);
    if (stats.mtimeMs < cutoff) {
      await fs.unlink(filePath);
      deleted.push(filePath);
    }
  }
  return deleted;
}

module.exports = { deleteOldClips };

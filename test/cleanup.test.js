'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { deleteOldClips } = require('../src/cleanup');

const NOW = new Date('2026-12-09T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

let tempDir;
beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ring-clips-'));
});
afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

async function makeFile(name, ageDays) {
  const filePath = path.join(tempDir, name);
  await fs.writeFile(filePath, 'x');
  const time = new Date(NOW.getTime() - ageDays * DAY_MS);
  await fs.utimes(filePath, time, time);
  return filePath;
}

describe('deleteOldClips', () => {
  test('deletes only clips older than the retention period', async () => {
    const oldClip = await makeFile('old.mp4', 15);
    await makeFile('new.mp4', 1);

    const deleted = await deleteOldClips(tempDir, 14, NOW);

    expect(deleted).toEqual([oldClip]);
    expect(await fs.readdir(tempDir)).toEqual(['new.mp4']);
  });

  test('leaves files that are not .mp4', async () => {
    await makeFile('notes.txt', 100);
    expect(await deleteOldClips(tempDir, 14, NOW)).toEqual([]);
  });

  test('does not follow symlinks or enter subfolders', async () => {
    const outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ring-outside-'));
    try {
      const outsideFile = path.join(outsideDir, 'precious.mp4');
      await fs.writeFile(outsideFile, 'x');
      const old = new Date(NOW.getTime() - 100 * DAY_MS);
      await fs.utimes(outsideFile, old, old);
      await fs.symlink(outsideFile, path.join(tempDir, 'link.mp4'));
      await fs.mkdir(path.join(tempDir, 'sub.mp4'));

      expect(await deleteOldClips(tempDir, 14, NOW)).toEqual([]);
      await expect(fs.access(outsideFile)).resolves.toBeUndefined();
    } finally {
      await fs.rm(outsideDir, { recursive: true, force: true });
    }
  });

  test('returns an empty list for an empty folder', async () => {
    expect(await deleteOldClips(tempDir, 14, NOW)).toEqual([]);
  });
});

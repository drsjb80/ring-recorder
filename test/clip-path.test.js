'use strict';

const { buildClipPath, safeCameraName, formatTimestamp } = require('../src/clip-path');

const DATE = new Date('2026-12-09T14:03:27.512Z');

describe('safeCameraName', () => {
  test.each([
    ['Front Door', 'Front_Door'],
    ['../../etc/passwd', 'etc_passwd'],
    ['-y', 'y'],
    ['Café porch', 'Cafe_porch'],
    ['', 'camera'],
    ['///', 'camera'],
    [undefined, 'camera'],
  ])('%p -> %p', (input, expected) => {
    expect(safeCameraName(input)).toBe(expected);
  });

  test('limits length to 64 characters', () => {
    expect(safeCameraName('a'.repeat(200))).toHaveLength(64);
  });
});

describe('formatTimestamp', () => {
  test('uses UTC with filename-safe separators', () => {
    expect(formatTimestamp(DATE)).toBe('2026-12-09_14-03-27');
  });
});

describe('buildClipPath', () => {
  test('builds a path inside the recordings folder', () => {
    expect(buildClipPath('/rec', 'Front Door', 'ding', DATE)).toBe(
      '/rec/2026-12-09_14-03-27_Front_Door_ding.mp4',
    );
  });

  test('stays inside the folder for a hostile camera name', () => {
    const clipPath = buildClipPath('/rec', '../../../root/.ssh/x', 'motion', DATE);
    expect(clipPath.startsWith('/rec/')).toBe(true);
    expect(clipPath).not.toContain('..');
  });

  test('rejects an unknown reason', () => {
    expect(() => buildClipPath('/rec', 'Door', '../x', DATE)).toThrow(/Unknown recording reason/);
  });
});

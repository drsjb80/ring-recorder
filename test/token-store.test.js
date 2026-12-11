'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { readToken, writeToken, validateToken } = require('../src/token-store');

const GOOD_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.abcDEF123_-+/=';

let tempDir;
beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ring-token-'));
});
afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe('validateToken', () => {
  test('accepts a plausible token', () => {
    expect(validateToken(GOOD_TOKEN)).toBe(GOOD_TOKEN);
  });

  test.each(['', 'short', 'has spaces in it but is long enough', 'rm -rf /; echo aaaaaaaaaaaaaaa', undefined])(
    'rejects %p',
    (token) => {
      expect(() => validateToken(token)).toThrow(/missing or malformed/);
    },
  );
});

describe('readToken / writeToken', () => {
  test('round-trips a token and trims the trailing newline', async () => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await writeToken(tokenFile, GOOD_TOKEN);
    expect(await fs.readFile(tokenFile, 'utf8')).toBe(`${GOOD_TOKEN}\n`);
    expect(await readToken(tokenFile)).toBe(GOOD_TOKEN);
  });

  test('writes the file readable by the owner only', async () => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await writeToken(tokenFile, GOOD_TOKEN);
    const { mode } = await fs.stat(tokenFile);
    expect(mode & 0o777).toBe(0o600);
  });

  test('replaces an existing token and leaves no temp file', async () => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await writeToken(tokenFile, GOOD_TOKEN);
    await writeToken(tokenFile, `${GOOD_TOKEN}NEW`);
    expect(await readToken(tokenFile)).toBe(`${GOOD_TOKEN}NEW`);
    expect(await fs.readdir(tempDir)).toEqual(['refresh-token']);
  });

  test('refuses to write a malformed token', async () => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await expect(writeToken(tokenFile, 'bad token')).rejects.toThrow(/malformed/);
    expect(await fs.readdir(tempDir)).toEqual([]);
  });

  test.each([
    ['the ring-auth-cli line', `"refreshToken": "${GOOD_TOKEN}"\n`],
    ['the line with a trailing comma', `  "refreshToken":"${GOOD_TOKEN}",\n`],
    ['a quoted token', `"${GOOD_TOKEN}"\n`],
  ])('reads %s', async (_name, contents) => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await fs.writeFile(tokenFile, contents);
    expect(await readToken(tokenFile)).toBe(GOOD_TOKEN);
  });

  test.each([
    ['a different label', `"accessToken": "${GOOD_TOKEN}"\n`],
    ['a junk value inside the quotes', '"refreshToken": "bad token"\n'],
    ['empty quotes', '"refreshToken": ""\n'],
  ])('rejects %s', async (_name, contents) => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await fs.writeFile(tokenFile, contents);
    await expect(readToken(tokenFile)).rejects.toThrow(/malformed/);
  });

  test('refuses to read an empty token file', async () => {
    const tokenFile = path.join(tempDir, 'refresh-token');
    await fs.writeFile(tokenFile, '\n');
    await expect(readToken(tokenFile)).rejects.toThrow(/malformed/);
  });
});

'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

// Ring refresh tokens are long base64-ish strings. This check is loose on
// purpose: it only catches an empty file, a pasted shell command, or junk.
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/=-]{20,8192}$/;

function validateToken(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
    throw new Error('Refresh token is missing or malformed');
  }
  return token;
}

async function readToken(tokenFile) {
  const contents = await fs.readFile(tokenFile, 'utf8');
  return validateToken(contents.trim());
}

// Write to a temp file and rename it over the old one. A rename is atomic,
// so a crash mid-write can never leave a half-written token behind (which
// would lock the service out of the account until you re-run the auth CLI).
async function writeToken(tokenFile, token) {
  validateToken(token);
  const tempFile = path.join(
    path.dirname(tokenFile),
    `.${path.basename(tokenFile)}.${process.pid}.tmp`,
  );
  // 0o600: the token is as good as your Ring password.
  await fs.writeFile(tempFile, `${token}\n`, { mode: 0o600 });
  await fs.rename(tempFile, tokenFile);
}

module.exports = { readToken, writeToken, validateToken };

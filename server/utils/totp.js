const crypto = require('crypto');

// Authenticator-app codes (RFC 6238): SHA-1, 6 digits, 30 seconds.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;

function generateSecret() {
  return Array.from(crypto.randomBytes(32), (b) => ALPHABET[b % 32]).join('');
}

function decodeBase32(secret) {
  let bits = '';
  for (const c of secret) bits += ALPHABET.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1e6).padStart(6, '0');
}

const currentStep = () => Math.floor(Date.now() / 1000 / STEP);

// Returns the matching time step, or null. Steps at or before lastStep are
// refused so that a code works only once.
function matchStep(secret, code, lastStep = 0) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const now = currentStep();
  for (const step of [now, now - 1, now + 1]) {
    if (step <= lastStep) continue;
    if (crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(String(code)))) return step;
  }
  return null;
}

function otpauthUrl(secret, email) {
  return `otpauth://totp/${encodeURIComponent(`PromptForge:${email}`)}?secret=${secret}&issuer=PromptForge`;
}

module.exports = { generateSecret, matchStep, otpauthUrl, codeAt, currentStep };

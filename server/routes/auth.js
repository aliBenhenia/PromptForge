const express = require('express');
const rateLimit = require('express-rate-limit');
const QRCode = require('qrcode');
const User = require('../models/User');
const auth = require('../middleware/auth');
const totp = require('../utils/totp');
const { sessionToken, twoFactorToken, verify } = require('../utils/tokens');
const { publicUser } = require('../utils/publicUser');
const { isEmail, isText } = require('../utils/validate');

const router = express.Router();

const MAX_CODE_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const TOTP_FIELDS = '+totpSecret +totpLastStep +codeFailures +codeLockedUntil';

const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
});

const finishLogin = async (user) => {
  user.lastLoginAt = new Date();
  await user.save();
  return { user: await publicUser(user), token: await sessionToken(user) };
};

// Checks an authenticator code, with a lock after repeated wrong codes.
// Returns an error message, or null when the code is right.
const checkCode = async (user, code) => {
  if (user.codeLockedUntil && user.codeLockedUntil > new Date()) {
    return 'Too many wrong codes. Please try again in 15 minutes.';
  }
  const step = user.totpSecret ? totp.matchStep(user.totpSecret, code, user.totpLastStep) : null;
  if (step !== null) {
    // Claim the step in one atomic update so the same code cannot be used twice.
    const claimed = await User.updateOne(
      { _id: user._id, totpLastStep: { $lt: step } },
      { $set: { totpLastStep: step, codeFailures: 0, codeLockedUntil: null } }
    );
    if (claimed.modifiedCount === 1) return null;
  }
  const updated = await User.findByIdAndUpdate(user._id, { $inc: { codeFailures: 1 } }, { returnDocument: 'after' }).select(TOTP_FIELDS);
  if (updated.codeFailures >= MAX_CODE_FAILURES) {
    await User.updateOne({ _id: user._id }, { $set: { codeFailures: 0, codeLockedUntil: new Date(Date.now() + LOCK_MS) } });
  }
  return 'Invalid or expired code';
};

router.post('/register', signInLimiter, async (req, res) => {
  const { name, email, password } = req.body;
  if (!isText(name, 2, 80)) return res.status(400).json({ error: 'Name must be 2 to 80 characters' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Please provide a valid email' });
  if (!isText(password, 6, 72)) return res.status(400).json({ error: 'Password must be 6 to 72 characters' });

  try {
    const user = await User.create({ name, email, password });
    res.status(201).json(await finishLogin(user));
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ error: 'User already exists' });
    throw error;
  }
});

router.post('/login', signInLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!isEmail(email) || typeof password !== 'string') {
    return res.status(400).json({ error: 'Invalid credentials' });
  }
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return res.status(400).json({ error: 'Invalid credentials' });
  }
  // The password is right, but the session starts only after the code.
  if (user.is2FAEnabled) {
    return res.json({ requires2FA: true, tempToken: await twoFactorToken(user) });
  }
  res.json(await finishLogin(user));
});

router.post('/verify-2fa', signInLimiter, async (req, res) => {
  const { tempToken, code } = req.body;
  let decoded;
  try {
    decoded = await verify(String(tempToken), '2fa');
  } catch {
    return res.status(400).json({ error: 'Your sign-in expired. Please log in again.' });
  }
  const user = await User.findById(decoded.id).select(TOTP_FIELDS);
  if (!user || !user.is2FAEnabled || user.tokenVersion !== decoded.v) {
    return res.status(400).json({ error: 'Your sign-in expired. Please log in again.' });
  }
  const problem = await checkCode(user, code);
  if (problem) return res.status(400).json({ error: problem });
  res.json(await finishLogin(await User.findById(user._id)));
});

router.get('/me', auth, async (req, res) => res.json(await publicUser(req.user)));

router.get('/2fa-status', auth, (req, res) => res.json({ is2FAEnabled: req.user.is2FAEnabled }));

// Step 1: create a secret and show it as a QR code. 2FA is still off.
router.post('/2fa/setup', auth, async (req, res) => {
  if (req.user.is2FAEnabled) return res.status(400).json({ error: '2FA is already enabled' });
  const secret = totp.generateSecret();
  await User.updateOne({ _id: req.user._id }, { $set: { totpSecret: secret, totpLastStep: 0 } });
  res.json({ secret, qrCode: await QRCode.toDataURL(totp.otpauthUrl(secret, req.user.email), { margin: 1, width: 220 }) });
});

// Step 2: turn 2FA on or off. Both need a valid code from the app.
router.post('/toggle-2fa', auth, async (req, res) => {
  const { enable, code } = req.body;
  if (typeof enable !== 'boolean') return res.status(400).json({ error: 'Enable flag is required' });
  const user = await User.findById(req.user._id).select(TOTP_FIELDS);
  if (user.is2FAEnabled === enable) return res.json({ is2FAEnabled: enable });
  if (!user.totpSecret) return res.status(400).json({ error: 'Set up your authenticator app first' });

  const problem = await checkCode(user, code);
  if (problem) return res.status(400).json({ error: problem });
  await User.updateOne(
    { _id: user._id },
    { $set: enable ? { is2FAEnabled: true } : { is2FAEnabled: false, totpSecret: null, totpLastStep: 0 } }
  );
  res.json({ message: `2FA ${enable ? 'enabled' : 'disabled'}`, is2FAEnabled: enable });
});

// Ends every session of this user, on all devices.
router.post('/logout-all', auth, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  res.json({ message: 'Signed out on all devices' });
});

module.exports = router;

const express = require('express');
const User = require('../models/User');
const { publicUser } = require('../utils/publicUser');
const { sessionToken } = require('../utils/tokens');
const { isEmail, isText } = require('../utils/validate');

const router = express.Router();

router.put('/profile', async (req, res) => {
  const { name, email } = req.body;
  if (!isText(name, 2, 80)) return res.status(400).json({ error: 'Name must be 2 to 80 characters' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Please provide a valid email' });
  try {
    req.user.name = name;
    req.user.email = email;
    await req.user.save();
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ error: 'Email already in use' });
    throw error;
  }
  res.json(await publicUser(req.user));
});

router.put('/password', async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || !isText(newPassword, 6, 72)) {
    return res.status(400).json({ error: 'New password must be 6 to 72 characters' });
  }
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: 'New password cannot be the same as current password' });
  }
  user.password = newPassword;
  user.tokenVersion += 1; // sign out other devices
  await user.save();
  res.json({ message: 'Password updated successfully', token: await sessionToken(user) });
});

module.exports = router;

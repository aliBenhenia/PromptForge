const PromptRequest = require('../models/PromptRequest');

const startOfToday = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

const countToday = (userId) =>
  PromptRequest.countDocuments({ user: userId, createdAt: { $gte: startOfToday() } });

const publicUser = async (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  requestsUsed: await countToday(user._id),
  requestLimit: user.requestLimit,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  lastLoginAt: user.lastLoginAt,
  is2FAEnabled: user.is2FAEnabled,
});

module.exports = { publicUser, countToday, startOfToday };
